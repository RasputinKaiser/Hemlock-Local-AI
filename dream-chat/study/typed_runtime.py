"""Optional local research adapter. Never launches a child during offline checks.

Import the pinned guard by absolute path. Do not replace its ownership, health,
admission, hard deadline, verification, cleanup or job containment functions.
"""
import hashlib,importlib.util,json,os,re,sys
from pathlib import Path
BASE="4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c"
TEMPLATE="3f9f91adce23f26eaac67d9f71cb6bd3042dcdfc613a946945167198cafd53dd"
HERE=Path(__file__).resolve().parent
SOURCE=HERE.parent/"electron/lab_service.py"
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
if sha(SOURCE)!=BASE: raise RuntimeError("Original controller changed")
spec=importlib.util.spec_from_file_location("pinned_guard",SOURCE)
guard=importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)
TEMPLATE_PATH=guard.ROOT/"benchmarks/cedar-maple-win-final-dec17/final-only.jinja"
must=guard.must
var=sha(Path(__file__))
engines={"liquid3":"liquid3","qwen4":"qwen4","maple":"maple","maple-final":"maple"}
def config(engine):
    must(engine in engines,"Unknown runtime")
    if engine=="maple-final":
        guard.file_check(TEMPLATE_PATH,TEMPLATE)
    return dict(adapter=var,controller=BASE,engine=engine,agent=engines[engine],
                template=TEMPLATE if engine=="maple-final" else None,
                responseFormat={"open":None,"object":{"type":"json_object"}})
def argv(cmd,engine):
    must(engine in engines,"Unknown runtime")
    if engine!="maple-final":return cmd
    guard.file_check(TEMPLATE_PATH,TEMPLATE)
    return cmd+["--chat-template-file",str(TEMPLATE_PATH),"--reasoning","off"]
def payload(body,arm):
    must(arm in ("open","object") and body.get("max_tokens")==128 and "response_format" not in body,"Invalid condition")
    return {**body,**({"response_format":{"type":"json_object"}} if arm=="object" else {})}
def install(engine):
    cfg=config(engine)
    original_request=guard.request
    original_command=guard.server_command
    class Formatted(guard.Service):
        def infer(self,msg):
            must(msg.get("agent")==cfg["agent"] and type(msg.get("prepare")) is bool,"Wrong target")
            arm=msg.get("arm")
            must(arm in ("object","open") and msg.get("maxTokens")==128,"Unknown condition")
            self.sink["formatTest"]=cfg
            audit=self.sink.setdefault("formatCalls",[])
            def issue(port,key,path,body=None,timeout=3):
                if body is not None:
                    must(path=="/v1/chat/completions","Unexpected endpoint")
                    body=payload(body,arm)
                    audit.append(dict(arm=arm,pid=self.child.pid,agent=cfg["agent"],format=body.get("response_format")))
                return original_request(port,key,path,body,timeout)
            guard.request=issue
            try:
                value=super().infer(msg)
                return dict(**value,arm=arm)
            finally:guard.request=original_request
    guard.server_command=lambda agent,port:argv(original_command(agent,port),engine)
    guard.Service=Formatted

def offline():
    def never(*args,**kwargs):raise RuntimeError("A CPU-only test attempted live admission")
    guard.workstation=guard.supervise=guard.exclusive=never
    guard.request=never
    guard.subprocess.Popen=never
    data=[]
    for engine,agent in engines.items():
        c=config(engine)
        base=guard.server_command(agent,40961)
        selected=argv(base,engine)
        must(selected[:len(base)]==base,"Changed launch arguments")
        must(("--chat-template-file" in selected)==(engine=="maple-final"),"Template isolation failed")
        b={"max_tokens":128,"messages":[{"role":"user","content":"example"}]}
        must(payload(b,"open")==b and payload(b,"object")==dict(b,response_format={"type":"json_object"}),"Request isolation failed")
        data.append(c)
    for f in [lambda:config("other"),lambda:payload({}, "object"),lambda:payload({"max_tokens":128},"repair")]:
        try:f()
        except RuntimeError:continue
        raise AssertionError("Unsafe mode not rejected")
    print(json.dumps(dict(mode="offline-only",config=data)))
if __name__=="__main__":
    try:
        if sys.argv[1:]==["--offline"]:offline()
        else:
            must(len(sys.argv)==5 and sys.argv[1]=="--format-session" and re.fullmatch("[0-9a-f]{32}",sys.argv[2]),"Use the reviewed local runner")
            run,engine,planid=sys.argv[2:]
            cfg=config(engine)
            path=guard.OUT/run/"format-plan.json"
            must(path.is_file() and path.resolve()==path and path.stat().st_nlink==1 and sha(path)==planid,"Plan mismatch")
            plan=json.loads(path.read_text("utf8"))
            must(plan.get("run")==run and plan["runtime"]==cfg,"Runtime not in plan")
            install(engine)
            sys.argv=[sys.argv[0],"--owned-session",run]
            guard.main()
    except Exception as e:
        guard.emit(stage="blocked",error=str(e) if type(e) is RuntimeError else type(e).__name__)
        sys.exit(2)
