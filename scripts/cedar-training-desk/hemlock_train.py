"""Hemlock local CL desk. Windows and macOS compatible. No model-managed commands."""
import argparse, contextlib, hashlib, json, os, re, secrets, sqlite3, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
HERE=Path(__file__).resolve().parent
LAB=HERE.parents[2]; WORK=LAB/'liquid-continual-dec22-v1'
DEFAULT=LAB/'hemlock-training-desk'
SOURCE=WORK/'cedar_weight_cl_motor_dispatch_v2/dev/protocol.json'
SOURCE_SHA='650b1b38c70a51fea3dd2fe484ec91c886ceaeae3252b9232283de6da619bebc'
PILOT=HERE/'pilot.py'
MODE=('old+','old-','new+','new-')
def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def read(p,max_size=16*1024**2):
    if p.stat().st_size>max_size:raise ValueError('Receipt exceeds bounded read size')
    return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,obj):
    dummy=p.with_name(p.name+'.'+secrets.token_hex(5)+'.tmp')
    dummy.write_text(json.dumps(obj,indent=2,allow_nan=False),encoding='utf8');dummy.replace(p)
def condensed(k,x):
    if not isinstance(x,dict):return None
    if all(type(x.get(z)) is int for z in ('win','n')):
        return dict(label=k,passed=x['win'],total=x['n'],violations=x.get('violations',0))
def report(p,prefix):
    try:
        j=read(p)
        if type(j.get('gate')) is not bool:return None
        groups=[]
        for seed,arms in j.get('route_scores',{}).items():
            groups += [y for a,x in arms.items() if (y:=condensed(f'{a} · {seed}',x))]
        for seed,arms in j.get('seeds',{}).items():
            if not isinstance(arms,dict):continue
            for mode,x in arms.get('modes',{}).items():
                if isinstance(x,dict):
                    v=condensed(f'{mode} · {seed}',x.get('scores',{}).get('after'))
                    if v:groups.append(v)
        for seed,arms in j.get('report',{}).items():
            if not isinstance(arms,dict):continue
            for mode,x in arms.items():
                if isinstance(x,dict):
                    v=condensed(f'{mode} · {seed}',x.get('arms',{}).get('memory',{}).get('scores'))
                    if v:groups.append(v)
        for tag in ('result','scores','metrics','report'):
            root=j.get(tag,{})
            if not isinstance(root,dict):continue
            for arm,v in root.items():
                if not isinstance(v,dict):continue
                for name,entry in v.items():
                    if isinstance(entry,dict) and type(entry.get('n')) is int and type(entry.get('selected')) is int:
                        groups.append(dict(label=f'{arm} · {name}',passed=entry['selected'],total=entry['n'],violations=None))
        return dict(id=p.relative_to(prefix).as_posix(), title=p.parent.parent.name if p.parent.name in ('dev','final') else p.parent.name,
                    lane=p.parent.name if p.parent.name in ('dev','final') else 'receipt',
                    status='Passed' if j['gate'] else 'Did not pass', rows=groups[:24],digest=sha(p),at=p.stat().st_mtime)
    except (OSError,ValueError,KeyError,TypeError):return None
class Desk:
    def __init__(self,root=DEFAULT):
        self.root=root.resolve();self.root.mkdir(parents=True,exist_ok=True)
        self.jobs=self.root/'jobs';self.jobs.mkdir(exist_ok=True)
        self.db=self.root/'desk.sqlite'
        with self.conn() as c:
            c.executescript("""PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY,recipe TEXT NOT NULL,method TEXT NOT NULL,budget INTEGER NOT NULL, checkpoint TEXT NOT NULL,state TEXT NOT NULL,created REAL NOT NULL, result TEXT);
            CREATE TABLE IF NOT EXISTS prefs(k TEXT PRIMARY KEY,v TEXT);
            """)
    @contextlib.contextmanager
    def conn(self):
        c=sqlite3.connect(self.db,timeout=8);c.row_factory=sqlite3.Row
        try:
            with c:yield c
        finally:c.close()
    def checkpoints(self,verify=False):
        root=WORK/'cedar_weight_cl_motor_dispatch_v2'
        dev=read(root/'dev/result.json'); final=read(root/'final/result.json')
        results=[]
        for k,label in [('parent_A','Cedar 2.12M · old skill parent'),('replay','Cedar 2.12M · replay candidate')]:
            p=root/'dev'/f'{k}.pt'
            valid=(p.is_file() and final.get('gate') is True and final['hashes'][k]==dev['hashes'][k] and (not verify or sha(p)==dev['hashes'][k]))
            results.append(dict(id=k,title=label,verified=valid,sha=dev['hashes'][k]))
        for j in sorted(self.jobs.glob('run-*/result.json'),reverse=True):
            if not re.fullmatch(r'run-[0-9]+',j.parent.name):continue
            f=j.parent/'candidate.pt'
            try:
                r=read(j)
                if f.is_file() and r['gate'] is True and (not verify or sha(f)==r['candidate_sha']):
                    results.append(dict(id=j.parent.name,title='Desk candidate '+j.parent.name.split('-')[-1],verified=True,sha=r['candidate_sha']))
            except (ValueError,KeyError,OSError):pass
        return results
    def resolve_checkpoint(self,k):
        ok=next((r for r in self.checkpoints(True) if r['id']==k and r['verified']),None)
        if not ok:raise ValueError('Choose a verified checkpoint')
        f=(WORK/'cedar_weight_cl_motor_dispatch_v2/dev'/f'{k}.pt') if k in ('parent_A','replay') else (self.jobs/k/'candidate.pt')
        return f.resolve(),ok['sha']
    def pick(self,k):
        _,s=self.resolve_checkpoint(k)
        with self.conn() as c:c.execute("INSERT OR REPLACE INTO prefs VALUES('selected',?)",(k,))
        return dict(id=k,digest=s,active_model_changed=False)
    def pick_get(self):
        with self.conn() as c:
            selected=c.execute("SELECT v FROM prefs WHERE k='selected'").fetchone()
        return selected[0] if selected else 'parent_A'
    def enqueue(self,recipe,method,budget):
        if recipe not in ('replay-plan','cpu-training') or method not in ('balanced','uniform') or type(budget) is not int or not 16<=budget<=128 or budget%4:
            raise ValueError('Select a preset and a replay budget of 16–128 in multiples of four')
        k=self.pick_get();self.resolve_checkpoint(k)
        with self.conn() as c:
            c.execute('INSERT INTO jobs(recipe,method,budget,checkpoint,state,created) VALUES(?,?,?,?,?,?)',(recipe,method,budget,k,'Queued',time.time()))
            q=c.execute('SELECT last_insert_rowid()').fetchone()[0]
        return dict(job=q,state='Queued')
    def run_next(self):
        with self.conn() as c:
            c.execute('BEGIN IMMEDIATE')
            if c.execute("SELECT 1 FROM jobs WHERE state='Running' LIMIT 1").fetchone():raise ValueError('A run is already active')
            z=c.execute("SELECT * FROM jobs WHERE state='Queued' ORDER BY id LIMIT 1").fetchone()
            if not z:raise ValueError('No queued run')
            job=dict(z);c.execute("UPDATE jobs SET state='Running' WHERE id=?",(job['id'],))
        dest=self.jobs/f"run-{job['id']}"
        try:
            dest.mkdir(exist_ok=False)
            checkpoint,cs=self.resolve_checkpoint(job['checkpoint'])
            if sha(SOURCE)!=SOURCE_SHA:raise ValueError('Replay source changed; no run started')
            train=read(SOURCE)['train']; allids={x['r']['id'] for x in train}
            assert len(allids)>0
            import random
            rng=random.Random(849376+job['id']); n=job['budget']
            if job['method']=='balanced':
                rows=[x for m in MODE for x in rng.sample([a for a in train if a['name']==m],n//4)]
            else:rows=rng.sample(train,n)
            counts={m:sum(x['name']==m for x in rows) for m in MODE}
            replay=dict(source_sha=SOURCE_SHA,mode=job['method'],seed=849376+job['id'],counts=counts,ids=[[x['r']['id'],x['name'],x['noise']] for x in rows],
                        rows=rows,checkpoint_sha=cs)
            write(dest/'plan.json',replay)
            if job['recipe']=='cpu-training':
                cpu=LAB/'benchmarks/distill-dec17/.venv/Scripts/python.exe'
                if not cpu.is_file():raise ValueError('The pinned Windows CPU environment is missing')
                with (dest/'training.log').open('wb') as log:
                    env=dict(os.environ,CUDA_VISIBLE_DEVICES='',OMP_NUM_THREADS='3',OPENBLAS_NUM_THREADS='1')
                    rr=subprocess.run([str(cpu),'-B','-u',str(PILOT),str(WORK),str(dest),str(checkpoint),cs],cwd=WORK,env=env,
                                      stdout=log,stderr=subprocess.STDOUT,timeout=420,check=False,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
                    if rr.returncode:raise ValueError(f'CPU pilot exited {rr.returncode}; check its training log')
                evidence=read(dest/'result.json')
                result=dict(counts=counts,gate=evidence['gate'],held=evidence['scores'],checkpoint=evidence['candidate_sha'])
                state='Passed' if evidence['gate'] else 'Did not pass'
            else:result=dict(counts=counts,gate=None);state='Planned'
        except Exception as error:
            state='Failed';result={'error':str(error)[:180]}
        with self.conn() as c:c.execute('UPDATE jobs SET state=?,result=? WHERE id=?',(state,json.dumps(result),job['id']))
        return dict(id=job['id'],state=state,result=result)
    def abandon_interrupted(self,id):
        # Operator recovery only; do not start another run while the original worker exists.
        with self.conn() as c:
            r=c.execute("UPDATE jobs SET state='Interrupted' WHERE id=? AND state='Running'",(id,))
        return {'changed':r.rowcount==1}
    def state(self):
        with self.conn() as c:
            jobs=[{**dict(j),'result':json.loads(j['result']) if j['result'] else None}
                  for j in c.execute('SELECT * FROM jobs ORDER BY id DESC LIMIT 30').fetchall()]
        scan=[]
        for p in WORK.iterdir():
            if not p.is_dir() or not p.name.startswith(('pallet','cedar_','cedar252m_','kin_native','native-lora','self-practice')):
                continue
            for f in (p/'result.json',p/'dev/result.json',p/'final/result.json'):
                if f.is_file() and (z:=report(f,WORK)):scan.append(z)
        status=dict(experiments=sorted(scan,key=lambda p:-p['at']),checkpoints=self.checkpoints(),
                    selected=self.pick_get(),jobs=jobs,disk_gib=round(__import__('shutil').disk_usage(LAB).free/2**30,1),cpu_only=True)
        return status
def serve(d,port):
    token=secrets.token_urlsafe(24)
    class Handler(BaseHTTPRequestHandler):
        def respond(self,obj,code=200,kind='application/json; charset=utf-8'):
            b=json.dumps(obj).encode() if isinstance(obj,(dict,list)) else obj.encode('utf8')
            self.send_response(code);self.send_header('Content-Type',kind);self.send_header('Content-Length',len(b))
            self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
            self.end_headers();self.wfile.write(b)
        def host_ok(self):return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}'
        def do_GET(self):
            if not self.host_ok():return self.respond({'error':'Denied host'},403)
            if self.path=='/api/state':return self.respond(d.state())
            asset={'/':('index.html','text/html'),'/desk.css':('desk.css','text/css'),'/desk.js':('desk.js','text/javascript')}.get(self.path)
            if asset:
                raw=(HERE/asset[0]).read_text(encoding='utf8').replace('LOCAL_NONCE',token)
                return self.respond(raw,kind=asset[1]+'; charset=utf-8')
            return self.respond({'error':'Not found'},404)
        def do_POST(self):
            origin=f'http://127.0.0.1:{self.server.server_port}'
            if not self.host_ok() or self.headers.get('Origin')!=origin or not secrets.compare_digest(self.headers.get('X-Desk-Nonce',''),token):
                return self.respond({'error':'Denied cross-origin action'},403)
            try:
                size=int(self.headers.get('Content-Length',0))
                if size<2 or size>4096:raise ValueError('Invalid request size')
                body=json.loads(self.rfile.read(size))
                if self.path=='/api/checkpoint':return self.respond(d.pick(body.get('id')))
                if self.path=='/api/queue':return self.respond(d.enqueue(body.get('recipe'),body.get('method'),body.get('budget')))
                if self.path=='/api/run':
                    if any(j['state']=='Running' for j in d.state()['jobs']):raise ValueError('A run is already active')
                    reserved=threading.Event(); outcome={}
                    def runner():
                        try:outcome['value']=d.run_next()
                        except ValueError as e:outcome['error']=str(e)
                        finally:reserved.set()
                    threading.Thread(target=runner,daemon=True).start()
                    if reserved.wait(.35) and 'error' in outcome:raise ValueError(outcome['error'])
                    return self.respond({'state':'Run requested'},202)
                return self.respond({'error':'Not found'},404)
            except (ValueError,TypeError,AttributeError) as e:return self.respond({'error':str(e)},400)
        def log_message(self,*_):pass
    class HTTP(ThreadingHTTPServer):daemon_threads=True
    with HTTP(('127.0.0.1',port),Handler) as server:
        print(f'http://127.0.0.1:{server.server_port}',flush=True)
        server.serve_forever()
def main():
    p=argparse.ArgumentParser(prog='hemlock-train');p.add_argument('--state-dir',type=Path,default=DEFAULT)
    s=p.add_subparsers(dest='action',required=True);s.add_parser('status');s.add_parser('runs')
    c=s.add_parser('select');c.add_argument('id')
    q=s.add_parser('queue');q.add_argument('recipe',choices=['replay-plan','cpu-training']);q.add_argument('--method',default='balanced',choices=['balanced','uniform']);q.add_argument('--budget',type=int,default=64)
    s.add_parser('run-next');g=s.add_parser('gui');g.add_argument('--port',type=int,default=8775)
    # Dispatch before Desk() creates a queue, state directory or WAL.
    s.add_parser('receipts',help='Read-only Neon verification and matched comparisons',add_help=False)
    if sys.argv[1:2]==['receipts']:
        sys.path.insert(0,str(HERE))
        import neon_receipts
        return sys.exit(neon_receipts.main(sys.argv[2:]))
    a=p.parse_args()
    if a.action=='receipts':p.error('Use receipts directly without --state-dir')
    d=Desk(a.state_dir)
    try:
        if a.action=='gui':return serve(d,a.port)
        out={'status':d.state,'runs':lambda:d.state()['experiments'],'select':lambda:d.pick(a.id),
             'queue':lambda:d.enqueue(a.recipe,a.method,a.budget),'run-next':d.run_next}[a.action]()
        print(json.dumps(out,indent=2))
    except (ValueError,OSError) as e:p.exit(2,f'hemlock-train: {e}\n')
if __name__=='__main__':main()
