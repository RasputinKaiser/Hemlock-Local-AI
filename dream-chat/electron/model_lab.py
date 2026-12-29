"""Hemlock Model Lab. Offline, bounded output-row experiments. JSON in and out."""
from __future__ import annotations
import base64, contextlib, hashlib, json, math, os, re, secrets, struct, sys, time
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
FROZEN=HERE
PREPARED=ROOT/"local-model-lab"/"inputs"
HOME=ROOT/"local-model-lab"/"trials"
PARENT="2fad7b4903781aca6b1171881f2d273989fe1735b6b3ea704bc486b472d98039"
PACK="6a2b6d9e16d89f2ed873a07de7483fffe199cb4f80b42f98bbd1e24ed1553322"
ENGINE="hemlock.model-lab.1"
BASE="base";LIMIT=12;DEPTH=2
def need(ok,msg):
    if not ok:raise ValueError(msg)
def sha(data):return hashlib.sha256(data).hexdigest()
def enc(data):return base64.b64encode(data).decode("ascii")
def dec(s):return base64.b64decode(s,validate=True)
def canon(v):
    return json.dumps(v,allow_nan=False,ensure_ascii=True,sort_keys=True,separators=(",",":")).encode()
def unique(items):
    d={}
    for k,v in items:
        need(k not in d,"DUPLICATE_KEY");d[k]=v
    return d
def parse(raw):
    def bad(_):raise ValueError("NONFINITE_NUMBER")
    return json.loads(raw,object_pairs_hook=unique,parse_constant=bad)
def exact(o,*keys):
    need(type(o)==dict and set(o)==set(keys),"INVALID_FIELDS")
def valid(s):return type(s)==str and re.fullmatch("[0-9a-f]{24}",s)
def checked(p,folder=False):
    need(p.is_dir() if folder else p.is_file(),"MISSING_ARTIFACT")
    need(p.resolve()==p and not p.is_symlink() and (folder or p.stat().st_nlink==1),"UNSAFE_REFERENCE")
    return p
def getfile(p,cap=1048576):
    checked(p);need(p.stat().st_size<=cap,"TOO_LARGE")
    with p.open("rb") as f:b=f.read(cap+1)
    need(len(b)<=cap,"TOO_LARGE")
    return b
def pinned(p,h,cap=1048576):
    raw=getfile(p,cap);need(sha(raw)==h,"PIN_MISMATCH");return parse(raw)
def save(p,raw):
    checked(p.parent,True);need(not p.exists(),"ALREADY_WRITTEN")
    tmp=p.with_name("part-"+secrets.token_hex(12))
    with tmp.open("xb") as f:f.write(raw);f.flush();os.fsync(f.fileno())
    os.rename(tmp,p)
def ledger():
    need((PREPARED/"activation-ledger.json").exists(),"MODEL_INPUTS_NOT_PREPARED")
    a=pinned(PREPARED/"activation-ledger.json",PACK)
    need(a["parentSha256"]==PARENT and [r["tokenId"] for r in a["rows"]]==[576,2932] and len(a["checks"])==16,"WRONG_LEDGER")
    return a
def read(b,fmt="e"):
    return struct.unpack("<2048"+fmt,b)
def dot(a,b):return math.fsum(x*y for x,y in zip(a,b))
def norm(x):return math.sqrt(dot(x,x))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def floor_rows(a):return {r["tokenId"]:dec(r["parent"]) for r in a["rows"]}

def revise(a,prior,case,strength):
    """One analytical addressable update. Preserve the matching opposite instruction."""
    need(type(strength) in (int,float) and strength in (.25,.5,1),"BOUNDED_EDIT_ONLY")
    checks={c["id"]:c for c in a["checks"]}
    need(type(case)==str and case in checks,"UNKNOWN_CASE")
    v=checks[case];key=v["anchor"]
    other=checks[case.rsplit("-",1)[0]+"-"+("advance" if v["goal"]=="retain" else "retain")]
    x=read(dec(v["activation"]),"f");guard=read(dec(other["activation"]),"f")
    factor=dot(x,guard)/dot(guard,guard)
    ortho=sub(x,(factor*q for q in guard))
    n2=dot(ortho,ortho);need(n2>1e-6,"DEGENERATE_CONTRAST")
    sign=1 if v["goal"]=="retain" else -1
    scale=sign*min(strength*2./n2,.30/math.sqrt(n2))
    after=struct.pack("<2048e",*(b+scale*d for b,d in zip(read(prior[key]),ortho)))
    need(norm(sub(read(after),read(floor_rows(a)[key])))<=.603,"ROW_BOUND")
    return {**prior,key:after}
def apply(a,prior,c):
    if c["mode"]=="case":return revise(a,prior,c["case"],c["strength"])
    return edit(a,prior,c["mode"],c["strength"])
def binding(rows):return sha(b"".join(struct.pack("<I",k)+b for k,b in sorted(rows.items())))
def public_rows(a,rows):
    return [dict(tokenId=r["tokenId"],piece=r["piece"],byteStart=r["byteStart"],length=4096,beforeSha256=sha(dec(r["parent"])),afterSha256=sha(rows[r["tokenId"]])) for r in a["rows"]]
def edit(a,prior,mode,strength):
    need(mode in ("target","sham","reverse") and type(strength) in (float,int) and strength in (.25,.5,1),"BOUNDED_EDIT_ONLY")
    new={}
    for r in a["rows"]:
        k=r["tokenId"];old=read(prior[k])
        d=read(dec(r["sham" if mode=="sham" else "target"]),"d")
        alpha=(-1 if mode=="reverse" else 1)*strength
        v=struct.pack("<2048e",*(x+alpha*y for x,y in zip(old,d)))
        need(norm(sub(read(v),read(dec(r["parent"]))))<=.603,"ROW_BOUND")
        new[k]=v
    return new

VOCAB="64215b5a8c1201a873770bcb7ce6e486e295d0e1ee466e936578a5b4ad7e50cb"
def outside():
    v=pinned(PREPARED/"model_vocab.json",VOCAB)
    need(v["parent"]==PARENT and v["allTokens"]==151936 and v["editable"]==[576,2932],"VOCAB_MISMATCH")
    return {c["id"]:c["unaffected"] for c in v["cases"]}
def stats(details,rows,base):
    def wins(g):return sum(d["correct"] for d in details if d["goal"]==g)
    def mean(g):return round(math.fsum(d["margin"] for d in details if d["goal"]==g)/8,7)
    def cnt(n):return sum(d["correct"] for d in details if d["goal"]=="advance" and d["copies"]==n)
    return dict(advanceWins=wins("advance"),advanceTotal=8,retainWins=wins("retain"),retainTotal=8,
      onsetWins=cnt(1),stuckWins=cnt(2),meanAdvanceMargin=mean("advance"),meanRetainMargin=mean("retain"),
      fullWins=sum(d["fullCorrect"] for d in details),fullTotal=len(details),eosCount=sum(d["first"]==151645 for d in details),
      fullAdvanceWins=sum(d["fullCorrect"] for d in details if d["goal"]=="advance"),
      fullRetainWins=sum(d["fullCorrect"] for d in details if d["goal"]=="retain"),
      changedRows=sum(rows[k]!=b for k,b in base.items()),
      deltaNorm=round(math.sqrt(sum(norm(sub(read(rows[k]),read(b)))**2 for k,b in base.items())),8))
def measure(a,rows,details=False):
    base=floor_rows(a);out=[];vecs={};fixed=outside();moving={k:read(b) for k,b in rows.items()}
    for v in a["checks"]:
        k=v["anchor"];h=read(dec(v["activation"]),"f")
        w=read(rows[k]);alt=read(dec(v["alternative"]));old=read(base[k])
        sign=1 if v["goal"]=="retain" else -1
        margin=sign*dot(h,sub(w,alt))
        row={k:v[k] for k in ("id","goal","anchor","other","copies","repeat","novel")}
        row.update(correct=margin>0,margin=round(margin,7),shift=round(sign*dot(h,sub(w,old)),7))
        # Both edited rows can displace the top fixed logit, even on the other row's prompt.
        ranked=sorted(fixed[v["id"]]+[[i,dot(h,weight)] for i,weight in moving.items()],key=lambda pair:(-pair[1],pair[0]))
        first=ranked[0][0]
        row.update(first=first,expected=v["label"],fullCorrect=first==v["label"],separation=round(ranked[0][1]-ranked[1][1],7))
        if details:
            vecs[v["id"]]=h
            row.update(activationNorm=round(norm(h),5),prompt=v["prefix"].split("<|im_start|>user\n")[-1].split("<|im_end|>")[0])
        out.append(row)
    if details:
        for r in out:
            x=vecs[r["id"]];other="advance" if r["goal"]=="retain" else "retain"
            y=vecs[r["id"].rsplit("-",1)[0]+"-"+other]
            r["pairedDistance"]=round(norm(sub(x,y)),6);r["pairedCosine"]=round(dot(x,y)/(norm(x)*norm(y)),7)
    return stats(out,rows,base),out
def writable():
    for d in [ROOT/"local-model-lab",HOME]:
        d.mkdir(exist_ok=True);checked(d,True)
def inspect(a):
    return dict(engine=ENGINE,ledgerSha256=PACK,parentSha256=PARENT,
        model="Maple Preview · TQ2_0 · FP16 output",weight="output.weight",shape=[151936,2048],
        preserved="Ternary blocks, embeddings and unlisted rows",
        methods=["target","sham","reverse"],caseEdits="model.revise corrects one prefix while preserving its opposite instruction. Reusing an observed failure is development only.",strengths=[.25,.5,1],maxDepth=DEPTH,maxCandidates=LIMIT,
        research=dict(opportunity="Original only. Goal all, advance, retain or a case ID. Depth 1 or 2. Preview only.",
                      divergence="Compare exact measured branch with original. Cases oar, bench, chalk or tins.",
                      studySha256=STUDY,hooksSha256=HOOKS),
        probes=16,derive=16,rows=[{k:r[k] for k in ("piece","tokenId","byteStart")} for r in a["rows"]],
        semantics="Positive means the requested token outranks the paired alternative. Measured on fixed constructed prefixes. This is not a writing quality score.",
        source="Frozen native CPU activations. Tests write actual FP16 rows in isolated branches. No default changes.",
        unsupported=["Liquid 3 and Qwen weight edits","Any other tensor","Publishing or replacing a model"])
def begin():
    writable();tid=secrets.token_hex(12);p=HOME/tid;p.mkdir()
    s=dict(trial=tid,active=BASE,budget=LIMIT,undo=[],candidates={},revision=0)
    save(p/"000.json",canon(dict(state=s,ledgerSha256=PACK,previous=None,op="model.begin")))
    return summary(s)
def summary(s):
    return dict(trial=s["trial"],budget=s["budget"],revision=s["revision"],active=s["active"],
        undoDepth=len(s["undo"]),candidates=[{k:c.get(k) for k in ("id","parent","mode","strength","tested","candidateSha256","intent","prediction","depth","case")} for c in s["candidates"].values()])
@contextlib.contextmanager
def open_trial(tid,readonly=False):
    need(valid(tid),"INVALID_TRIAL")
    p=checked(HOME/tid,True)
    busy=p/"busy"
    if readonly:
        need(not os.path.lexists(busy),"TRIAL_BUSY")
    else:
        try:handle=busy.open("xb")
        except FileExistsError:raise ValueError("TRIAL_BUSY")
    try:
        hist=sorted(p.glob("[0-9][0-9][0-9].json"))
        need(0<len(hist)<=100,"TRIAL_LOG")
        prev=None
        for i,f in enumerate(hist):
            need(f.name==f"{i:03}.json","TRIAL_LOG")
            raw=getfile(f,100000);row=parse(raw)
            need(row["previous"]==prev and row["ledgerSha256"]==PACK and row["state"]["trial"]==tid and row["state"]["revision"]==i,"TRIAL_CHAIN")
            prev=sha(raw)
        s=row["state"]
        need(0<=s["budget"]<=LIMIT and s["budget"]+len(s["candidates"])==LIMIT,"TRIAL_BUDGET")
        def commit(op):
            need(not readonly,"READ_ONLY")
            need(i<99,"HISTORY_LIMIT");s["revision"]+=1
            save(p/f"{i+1:03}.json",canon(dict(state=s,ledgerSha256=PACK,previous=prev,op=op)))
        yield p,s,commit
        if readonly:
            need(not os.path.lexists(busy) and hist==sorted(p.glob("[0-9][0-9][0-9].json"))
                and sha(getfile(hist[-1],100000))==prev,"TRIAL_CHANGED")
    finally:
        if not readonly:
            handle.close()
            checked(busy).unlink()
def get_rows(a,p,s,identifier,depth=0):
    if identifier==BASE:return floor_rows(a)
    need(valid(identifier) and identifier in s["candidates"] and depth<DEPTH,"UNKNOWN_CANDIDATE")
    c=s["candidates"][identifier];prior=get_rows(a,p,s,c["parent"],depth+1)
    made=apply(a,prior,c)
    raw=getfile(p/(identifier+".f16"),8192)
    need(raw==b"".join(made.values()) and c["candidateSha256"]==binding(made),"PATCH_DRIFT")
    return made
def scored(s,i):return i==BASE or bool(s["candidates"].get(i,{}).get("tested"))

def claims(x):
    intent=x.get("intent");pred=x.get("prediction")
    if "intent" in x or "prediction" in x:
        need(type(intent)==str and 0<len(intent.strip())<=300 and all(ord(c)>=32 for c in intent),"BAD_INTENT")
        exact(pred,"advanceWins","retainWins")
        need(all(type(n)==int and 0<=n<=8 for n in pred.values()),"BAD_FORECAST")
    return intent,pred
def evidence(a,cid,c,rows):
    record=dict(id=cid,mode=c.get("mode","base"),strength=c.get("strength",0),candidateSha256=binding(rows),
                rows=public_rows(a,rows),measured=False,childSha256=None,receiptSha256=None,nativeMetrics=None,proseMeasured=False)
    pilot=pilot_data()
    for mode,r in pilot["arms"].items():
        if r["candidateSha256"]!=record["candidateSha256"] or r["rows"]!=record["rows"]:continue
        source={k:v for k,v in r.items() if k!="receiptSha256"}
        need(r["parentSha256"]==PARENT and sha(canon(source))==r["receiptSha256"],"STALE_MEASUREMENT")
        record.update(measured=True,measuredArm=mode,regime=r.get("regime","Frozen direct pilot"),measuredAt=r.get("measuredAt"),childSha256=r["childSha256"],receiptSha256=r["receiptSha256"],
            nativeMetrics=r["nativeMetrics"],proseMeasured=True,engine=r["engine"],
            firstMatches=sum(x["first"]==x["projected"] for x in r["nativeDetails"]),
            prose=[{k:v for k,v in x.items() if k not in ("text","prompt")} for x in r["prose"]])
        break
    return record
PILOT="e453b4801d4141b972c31d812b9a0eaef215171efd760fbcf3bc5456e4466ac0"
def pilot_data():
    p=pinned(FROZEN/"model_pilot.json",PILOT)
    need(p["ledger"]==PACK and p["vocab"]==VOCAB,"UNBOUND_PILOT")
    extra=pinned(FROZEN/"model_later.json","74fc301537b43f06babb6631c4fac6f4cd9f10ea12153ff99fe2082576db49cf")
    need(extra["ledger"]==PACK and extra["vocab"]==VOCAB and extra["plan"]==p["plan"] and not (extra["arms"].keys() & p["arms"].keys()),"UNBOUND_LATER")
    p["arms"].update(extra["arms"])
    return p
# Offline telemetry reproduced from work/maple-review/model_xray.py (2489c57840611b84).
def xray(a,fixed,current,parent,pilot,arm):
    import base64,hashlib,math,struct
    def check(b):
        if not b:raise ValueError("XRAY_MISMATCH")
    def vec(b,k="e"):
        return struct.unpack("<2048"+k,b)
    def unpack(x,k="e"):
        return vec(base64.b64decode(x,validate=True),k)
    def signature(rows):
        return hashlib.sha256(b"".join(struct.pack("<I",k)+b for k,b in sorted(rows.items()))).hexdigest()
    movable={576,2932}
    check(set(current)==set(parent)==movable and len(a["checks"])==16)
    now={k:vec(b) for k,b in current.items()}
    old={k:vec(b) for k,b in parent.items()}
    native={}
    if arm is not None:
        src=pilot["arms"][arm]
        check(signature(current)==src["candidateSha256"] and src["parentSha256"]==a["parentSha256"])
        native={r["id"]:r for r in src["nativeDetails"]}
        check(len(native)==16)
    def dot(w,h):
        return math.fsum(x*y for x,y in zip(w,h))
    out=[];loss=[];gain=[];blocked=[];hidden=[];flips=[]
    for v in a["checks"]:
        name=v["id"];goal=v["label"];anchor=v["anchor"];alt=v["other"]
        h=unpack(v["activation"],"f")
        check(anchor in movable and alt not in movable and goal in (anchor,alt))
        rest=dict(fixed[name])
        check(len(rest)==2 and not set(rest)&movable)
        # The unchanged answer may fall below BOTH cached competitors. Recover its
        # own logit from the activation, never substitute the runner-up's score.
        if alt not in rest:rest[alt]=dot(unpack(v["alternative"]),h)
        def rank(weights):
            scores={**rest,**{k:dot(w,h) for k,w in weights.items()}}
            check(all(math.isfinite(x) for x in scores.values()))
            order=sorted(scores,key=lambda k:(-scores[k],k))
            first=order[0];runner=order[1]
            rival=first if first!=goal else runner
            return first,rival,scores[goal]-scores[rival],scores[first]-scores[runner],scores
        first,rival,margin,gap,z=rank(now)
        previous,_,prior,_,_=rank(old)
        fixed_leader=max(rest,key=rest.get)
        deficit=rest[fixed_leader]-rest[goal] if goal not in movable else 0.
        if deficit>0:blocked.append(name)
        if previous==goal and first!=goal:loss.append(name)
        if previous!=goal and first==goal:gain.append(name)
        other=anchor if goal==alt else alt
        if z[goal]>z[other] and first!=goal:hidden.append(name)
        actual=native.get(name)
        if arm is not None:
            check(actual is not None and actual["expected"]==goal and actual["projected"]==first)
            if first!=actual["first"]:flips.append(name)
        out.append([name,goal,previous,first,rival,round(margin,4),round(margin-prior,4),
                    round(gap,4),fixed_leader,round(deficit,4),actual["first"] if actual else None])
    check(len({r[0] for r in out})==16)
    return dict(columns=["case","wanted","parentTop","previewTop","bestRival","wantedMargin","marginChange",
        "topTwoGap","fixedTop","fixedDeficit","nativeTop"],rows=out,blocked=blocked,gained=gain,lost=loss,
        pairOnly=hidden,disagreements=flips if arm is not None else None,
        scope="Prefix projection vs immediate parent. Positive fixedDeficit means neither editable row can make the desired token win with this activation. Native ID requires a matching run. 151645 is stop. No prose verdict.")
# Vendored, reviewed pure query module. Only byte-exact local code is loaded.
# No search path, pycache or caller-controlled module, path, or Python source.
HOOKS="ecaead0a8f7069c36f5c632003e4e76a508bf95871f6e3b97ec0a53d86d7b9cc"
STUDY="d5891019aad86e03d15542ebe3be71268f12dcaf98b04d1865c4b354a0e7cc8b"
CASES=("oar","bench","chalk","tins")
def research(a):
    raw=getfile(HERE/"research_hooks.py",8192)
    need(sha(raw)==HOOKS,"HOOK_MISMATCH")
    study=pinned(FROZEN/"research-data.json",STUDY,80000)
    need(study["original"]==binding(floor_rows(a)) and study["editable"]==[576,2932]
         and set(study["reports"])=={"all","advance","retain",*(c["id"] for c in a["checks"])},"STUDY_BINDING")
    hooks={"__name__":"hemlock_pinned_research"}
    exec(compile(raw,"research_hooks.py","exec"),hooks)
    return study,hooks
def opportunity_report(a,tid,v):
    exact(v,"trial","goal","depth")
    goal,depth=v["goal"],v["depth"]
    need(type(goal)==str and goal in {"all","advance","retain",*(c["id"] for c in a["checks"])},"UNKNOWN_GOAL")
    need(type(depth)==int and depth in (1,2),"INVALID_DEPTH")
    study,hooks=research(a)
    result=hooks["opportunity"](study,goal,depth)
    need(result["goal"]==goal and result["depth"]==depth,"GOAL_MISMATCH")
    # Independently reconstruct any suggested path in memory on the original rows.
    suggestion=result["suggested"]
    if suggestion is not None:
        rows=floor_rows(a)
        need(1<=len(suggestion["path"])<=depth,"STUDY_PATH")
        for step in suggestion["path"]:
            mode,strength=step.split("@")
            rows=edit(a,rows,mode,float(strength))
        need(binding(rows)==suggestion["id"],"STUDY_PATH")
        stats,cases=measure(a,rows)
        need(stats["fullWins"]==suggestion["full"] and stats["fullAdvanceWins"]==suggestion["advance"]
             and stats["fullRetainWins"]==suggestion["retain"] and stats["eosCount"]==suggestion["stops"]
             and suggestion["winners"]==[x["first"] for x in cases],"STUDY_PROJECTION")
    return dict(trial=tid,id=BASE,candidateSha256=study["original"],ledgerSha256=PACK,
         studySha256=STUDY,hooksSha256=HOOKS,measured=False,**result)
def divergence_report(a,tid,cid,c,rows,case):
    need(type(case)==str and case in CASES,"UNKNOWN_PROSE_CASE")
    need(cid!=BASE,"EDIT_REQUIRED")
    study,hooks=research(a)
    arms=pilot_data()["arms"]
    def qualify(identifier,config,patch):
        verified=evidence(a,identifier,config,patch)
        need(verified["measured"] and verified["proseMeasured"],"NO_NATIVE_MEASUREMENT")
        mode=verified["measuredArm"];record=arms[mode]
        need(record["candidateSha256"]==verified["candidateSha256"] and
             record["receiptSha256"]==verified["receiptSha256"] and
             record["childSha256"]==verified["childSha256"],"STALE_MEASUREMENT")
        evidence_row=study["measured"].get(record["candidateSha256"])
        need(evidence_row is not None,"NO_NATIVE_TOKENS")
        story=evidence_row["stories"][case]
        matches=[p for p in record["prose"] if p["id"]==case]
        need(len(matches)==1,"UNKNOWN_PROSE_CASE")
        observed=matches[0]
        need(sha(observed["text"].encode("utf-8"))==story["text"] and
            observed["generated"]==len(story["tokens"]) and observed["stop"]==story["stop"]
            and all(type(t)==int and 0<=t<151936 for t in story["tokens"]),"STORY_MISMATCH")
        return mode,record,observed["prompt"]
    _,base,bprompt=qualify(BASE,{},floor_rows(a))
    mode,edited,eprompt=qualify(cid,c,rows)
    need(bprompt==eprompt,"PROMPT_MISMATCH")
    try:result=hooks["divergence"](study,base,edited,case)
    except ValueError:raise ValueError("DIVERGENCE_BINDING") from None
    return dict(trial=tid,id=cid,measured=True,measuredArm=mode,reference=BASE,
        candidateSha256=edited["candidateSha256"],modelSha256=edited["childSha256"],studySha256=STUDY,
        hooksSha256=HOOKS,baseReceiptSha256=base["receiptSha256"],receiptSha256=edited["receiptSha256"],**result)
# Synthetic exercises. This route is independent of model weights, adapters,
# pilot transcripts, active trials and the grading code.
EXERCISES=ROOT/"local-model-lab"/"exercises"
CASE_PIN="11cdd9df9310c442fbcb2f7394e575899e6f92f77d7188392bae036774fd43d0"
EXERCISE_COMMANDS=("model.challenge","model.inspectVector","model.vector","model.compareVectors","model.submitVector")
PROPOSALS=4
def vector_case(case):
    panel=pinned(FROZEN/"constraint_cases.json",CASE_PIN,8192)
    need(type(case)==str and case in panel["cases"],"UNKNOWN_EXERCISE")
    return [dict(check=i,role=r,activation=h,oldGap=old,requiredSign=sign)
        for i,(r,h,old,sign) in enumerate(panel["cases"][case],1)]
def vector_feedback(checks,x):
    need(type(x)==list and len(x)==3 and all(type(k)==int and -2<=k<=2 for k in x),"BOUNDED_INTEGER_VECTOR")
    need(type(checks)==list and 0<len(checks)<=64,"INVALID_CHECKS")
    rows=[]
    for i,c in enumerate(checks,1):
        exact(c,"check","role","activation","oldGap","requiredSign")
        need(type(c["check"])==int and c["check"]==i and c["role"] in ("onset","after","control")
            and type(c["activation"])==list and len(c["activation"])==3 and all(type(n)==int for n in c["activation"])
            and type(c["oldGap"])==int and type(c["requiredSign"])==int and c["requiredSign"] in (-1,1),"INVALID_CHECKS")
        shift=sum(a*b for a,b in zip(c["activation"],x,strict=True))
        gap=c["oldGap"]+shift
        signed=c["requiredSign"]*gap
        rows.append(dict(**c,dot=shift,newGap=gap,signedMargin=signed,shortBy=max(0,1-signed),passed=signed>=1))
    return dict(vector=x,squaredNorm=sum(k*k for k in x),passed=sum(q["passed"] for q in rows),total=len(rows),
        failures=[q["check"] for q in rows if not q["passed"]],rows=rows)
def vector_delta(left,right):
    items=list(zip(left["rows"],right["rows"],strict=True))
    return dict(fixed=[p["check"] for p,q in items if not p["passed"] and q["passed"]],
        regressed=[p["check"] for p,q in items if p["passed"] and not q["passed"]],
        squaredNormChange=right["squaredNorm"]-left["squaredNorm"],
        marginChange=[q["signedMargin"]-p["signedMargin"] for p,q in items])
def vector_persist(path,seq,episode,previous,request):
    raw=canon(dict(seq=seq,episode=episode,panel=CASE_PIN,previous=previous,request=request))
    h=sha(raw);save(path/(f"{seq:02}-"+h+".json"),raw)
    return h
def vector_index(path):
    files=sorted(path.glob("*.json"))
    need(1<=len(files)<=PROPOSALS+2,"EXERCISE_CHAIN")
    return files
def exercise_action(name,v):
    if name=="model.challenge":
        exact(v,"case")
        vector_case(v["case"])
        for d in (ROOT/"local-model-lab",EXERCISES):
            d.mkdir(exist_ok=True);checked(d,True)
        eid=secrets.token_hex(12);p=EXERCISES/eid;p.mkdir()
        vector_persist(p,0,eid,None,v)
        name="model.inspectVector";v={"episode":eid}
    need(valid(v.get("episode")),"INVALID_EPISODE")
    eid=v["episode"];p=checked(EXERCISES/eid,True)
    writable=name in ("model.vector","model.submitVector")
    lock=p/"busy"
    if writable:
        try:handle=lock.open("xb")
        except FileExistsError:raise ValueError("EXERCISE_BUSY")
    else:need(not os.path.lexists(lock),"EXERCISE_BUSY")
    try:
        # Derive every score from the immutable checks and bounded submissions.
        # The event log cannot inject answers, instructions or trusted scores.
        hist=vector_index(p)
        previous=None;chosen=None;items={};sent=False
        def lookup(k):
            need(type(k)==str and k in items,"UNKNOWN_VECTOR")
            return items[k]
        def push(data):
            nonlocal chosen,sent
            need(not sent,"EXERCISE_SEALED")
            if "id" in data:
                exact(data,"id")
                choice=data["id"]
                if choice is not None:lookup(choice)
                chosen=choice;sent=True
                return
            exact(data,"parent","vector")
            parent=lookup(data["parent"])
            feedback=vector_feedback(checks,data["vector"])
            need(len(items)<=PROPOSALS,"VECTOR_LIMIT")
            n=len(items)
            key=sha(canon([eid,n,data]))[:16]
            need(key not in items,"VECTOR_ID_COLLISION")
            items[key]=dict(id=key,parent=parent["id"],**feedback)
            return items[key]
        for seq,f in enumerate(hist):
            raw=getfile(f,2048);digest=sha(raw);e=parse(raw)
            need(f.name==f"{seq:02}-"+digest+".json" and raw==canon(e) and e.get("seq")==seq and
                 e.get("episode")==eid and e.get("previous")==previous and e.get("panel")==CASE_PIN,"EXERCISE_CHAIN")
            exact(e,"seq","episode","previous","panel","request")
            if seq==0:
                exact(e["request"],"case")
                case=e["request"]["case"];checks=vector_case(case)
                items[BASE]=dict(id=BASE,parent=None,**vector_feedback(checks,[0,0,0]))
            else:push(e["request"])
            previous=digest
        def compact(x):
            return {k:v for k,v in x.items() if k not in ("rows","total")}
        response={}
        if name=="model.inspectVector":
            exact(v,"episode")
            response=dict(checks=checks,proposals=[compact(x) for x in items.values()],
               rule="Use one absolute integer vector of length 3 in [-2,2]. Each requiredSign * (oldGap + activation dot vector) must be >= 1. Prefer the least squared norm. A null submission claims impossibility. No answer key provided.")
        elif name=="model.compareVectors":
            exact(v,"episode","left","right")
            left=lookup(v["left"]);right=lookup(v["right"])
            table=[dict(check=x["check"],role=x["role"],before=x["signedMargin"],after=y["signedMargin"],shortBy=y["shortBy"])
                for x,y in zip(left["rows"],right["rows"],strict=True)]
            response=dict(left=compact(left),right=compact(right),rows=table,**vector_delta(left,right))
        elif name=="model.vector":
            exact(v,"episode","parent","vector")
            need(not sent,"EXERCISE_SEALED")
            data=dict(parent=v["parent"],vector=v["vector"])
            lookup(data["parent"]);vector_feedback(checks,data["vector"])
            duplicate=next((x for x in items.values() if x["parent"]==data["parent"] and x["vector"]==data["vector"]),None)
            x=duplicate or push(data)
            if duplicate is None:previous=vector_persist(p,len(hist),eid,previous,data)
            response=dict(**x,reused=duplicate is not None,**vector_delta(lookup(x["parent"]),x))
        elif name=="model.submitVector":
            exact(v,"episode","id")
            data=dict(id=v["id"]);push(data)
            previous=vector_persist(p,len(hist),eid,previous,data)
        else:raise ValueError("UNSUPPORTED_ACTION")
        if not writable:
            need(not os.path.lexists(lock) and hist==vector_index(p),"EXERCISE_CHANGED")
        status=dict(episode=eid,case=case,kind="synthetic",deployed=False,receiptSha256=previous,
           budget=PROPOSALS,remaining=PROPOSALS-len(items)+1,sealed=sent)
        if sent:
            status["submission"]=dict(id=chosen,vector=lookup(chosen)["vector"] if chosen is not None else None,
                claim="candidate" if chosen is not None else "impossible",graded=False)
        return dict(**status,**response)
    finally:
        if writable:handle.close();checked(lock).unlink()

# The adapter archive has no trial IDs or editable-row claims. Its matched inputs
# and stop IDs are checked against eight raw receipts before the release is built.
ARCHIVE="fed7022551512ba1af4c85decf08037afb6dd7ddc562cc33f34bf7ee0adbb28b"
ARM_NAMES=("original","start","protected","ranking")
def first_split(a,b):
    n=next((i for i,(x,y) in enumerate(zip(a,b)) if x!=y),min(len(a),len(b)))
    return n
def tail_cycle(r):
    # A cadence is descriptive only. Require three full exact copies among
    # consecutively flagged terminal sentences. Retain the detector's own labels.
    n=r["metrics"]["terminalRepeatEvents"]
    if n<3:return None
    tail=[r["text"][a:b] for a,b in r["spans"][-n:]]
    return next((k for k in range(1,n//3+1) if tail[k:]==tail[:-k]),None)
def compare_writing(case,adapter):
    a=case["arms"]["original"];b=case["arms"][adapter]
    x=a["metrics"];y=b["metrics"]
    delta=y["unwanted"]-x["unwanted"]
    excess=y["words"]-200
    if delta>0:
        decision="regression"
        reason=f"{delta} more flagged sentences. Both hit the cap. Only the original briefly resumes." if x["resumesEver"] and not y["resumesEver"] and x["stop"]==y["stop"]=="limit" else f"{delta} more flagged sentences."
    elif x["natural"] and not y["natural"] or y["stuck"] or y["partialTail"]:
        decision="hold";reason="Incomplete ending or terminal repeats. Review the tail."
    elif x["unwanted"]==y["unwanted"]==0 and excess>0:
        decision="hold"
        reason=f"No repeated sentences. Both miss the word limit by {x['words']-200} and {excess} words, respectively."
    else:
        decision="review";reason="Compare the prompt and ending before any change."
    u,v=a["ids"],b["ids"];n=first_split(u,v);c=first_split(a["text"],b["text"])
    same=[k for k,r in case["arms"].items() if k!=adapter and
          (r["ids"],r["text"],r["metrics"]["stop"])==(v,b["text"],y["stop"])]
    return dict(decision=decision,reason=reason,additionalRepeats=delta,wordChange=y["words"]-x["words"],
        sameOutputAs=same,divergence=dict(sharedTokens=n,originalID=u[n] if n<len(u) else None,
        adapterID=v[n] if n<len(v) else None,sharedCodepoints=c,kind="same" if u==v else "length" if n==min(len(u),len(v)) else "token"))
def passage_summary(r):
    m=r["metrics"];review=r["reading"]
    return dict(arm=r["arm"],words=m["words"],stop=m["stop"],flags=m["unwanted"],stuck=m["stuck"],
        terminal=m["terminalRepeatEvents"],firstFlagIndex=m["onset"],adjacent=m["immediate"],resumed=m["resumesAfterLast"],newAfterFirst=m["resumesEver"],tailCycle=tail_cycle(r),
        tokens=m["generated"],refrain=m["refrain"],promptEchoes=m["echoes"],quote=review["quote"],offset=review["offset"],
        reading=review["note"],rawSha256=r["sourceSha256"])
def passage_query(name,v):
    data=pinned(FROZEN/"passage_ledger.json",ARCHIVE,131072)
    need(data["schema"]=="hemlock.writing.1" and data["modelSha256"]==PARENT,"ARCHIVE_MISMATCH")
    head=dict(scope=data["scope"],archiveSha256=ARCHIVE)
    if name=="model.passages":
        exact(v)
        rows=[]
        for key,c in data["cases"].items():
            rows.append(dict(case=key,title=c["title"],rows=[[arm,r["metrics"]["unwanted"],r["metrics"]["words"],r["metrics"]["stop"],
                  "reference" if arm=="original" else compare_writing(c,arm)["decision"]]
                  for arm in ARM_NAMES for r in (c["arms"][arm],)]))
        return dict(**head,columns=["arm","flagged sentences","words","stop","review"],cases=rows,
            settings="Greedy, 448 generated tokens maximum. Target 130 to 200 words.",
            actions="model.passage {case,adapter} compares against original. model.excerpt {case,arm,offset} pages raw text. No trial needed.")
    key=v.get("case")
    need(type(key)==str and key in data["cases"],"UNKNOWN_PASSAGE")
    c=data["cases"][key]
    if name=="model.excerpt":
        exact(v,"case","arm","offset")
        arm=v["arm"];i=v["offset"]
        need(type(arm)==str and arm in ARM_NAMES,"UNKNOWN_ARM")
        row=c["arms"][arm];t=row["text"]
        need(type(i)==int and 0<=i<len(t),"INVALID_OFFSET")
        j=min(i+480,len(t))
        # Original code-point offsets, including a repeat that straddles two pages.
        marks=[[e["i"],*row["spans"][e["i"]],e["prior"]] for e in row["repeats"]
               if row["spans"][e["i"]][0]<j and row["spans"][e["i"]][1]>i]
        return dict(**head,case=key,arm=arm,offset=i,next=j if j<len(t) else None,total=len(t),text=t[i:j],
                    flags=marks,columns=["sentenceIndex","start","endExclusive","previousIndex"],
                    unit="Zero-based Unicode code points in the complete passage",rawSha256=row["sourceSha256"])
    exact(v,"case","adapter")
    arm=v["adapter"]
    need(type(arm)==str and arm in ARM_NAMES[1:],"UNKNOWN_ADAPTER")
    a=c["arms"]["original"];b=c["arms"][arm]
    comparison=compare_writing(c,arm)
    reply=dict(**head,case=key,adapter=arm,title=c["title"],instruction=c["instruction"],
             original=passage_summary(a),edited=passage_summary(b),**comparison,
             limits="AI readings are post hoc. Flag counts exclude only valid refrains. Code-point and token offsets are independent. Keep defaults.")
    n=comparison["divergence"]["sharedCodepoints"]
    reply["splitExcerpt"]={"offset":max(0,n-32),"original":a["text"][max(0,n-32):n+84],"edited":b["text"][max(0,n-32):n+84]}
    # The OS renders the original Unicode text. Task transports receive bounded
    # evidence and can request any slice, never a silently clipped long passage.
    def document(r):
        return {k:v for k,v in r.items() if k!="ids"}|dict(provenance=data["runs"][r["arm"]])
    reply["document"]=dict(original=document(a),edited=document(b),provenance=data["armProvenance"],
             settings=data["settings"],modelSha256=data["modelSha256"],inputSha256=c["inputSha256"],inputTokens=c["inputTokens"])
    return reply

def act(req):
    exact(req,"command","input")
    name=req["command"];v=req["input"]
    need(type(name)==str and type(v)==dict,"BAD_REQUEST")
    if name in ("model.passages","model.passage","model.excerpt"):return passage_query(name,v)
    if name in EXERCISE_COMMANDS:return exercise_action(name,v)
    a=ledger()
    if name=="model.inspect" and v=={}:return inspect(a)
    if name=="model.begin":exact(v);return begin()
    need(name in ("model.inspect","model.observe","model.propose","model.revise","model.test","model.compare","model.branch","model.rollback","model.evidence","model.read","model.xray","model.opportunity","model.divergence"),"UNSUPPORTED_ACTION")
    tid=v.get("trial")
    with open_trial(tid,readonly=name in ("model.opportunity","model.divergence")) as (p,s,commit):
        def rows(k):return get_rows(a,p,s,k)
        if name=="model.inspect":
            exact(v,"trial")
            return summary(s)
        if name=="model.opportunity":return opportunity_report(a,tid,v)
        if name=="model.divergence":
            exact(v,"trial","id","case")
            cid=v["id"];r=rows(cid)
            need(scored(s,cid),"TEST_FIRST")
            return divergence_report(a,tid,cid,s["candidates"].get(cid,{}),r,v["case"])
        if name=="model.observe":
            exact(v,"trial",*(["id"] if "id" in v else []))
            cid=v.get("id",s["active"])
            need(scored(s,cid),"TEST_FIRST");r=rows(cid)
            metrics,details=measure(a,r,True)
            return dict(trial=tid,id=cid,active=s["active"],metrics=metrics,rows=details,source="fixed-prefix projection",candidateSha256=binding(r))
        if name in ("model.propose","model.revise"):
            specific=name=="model.revise"
            exact(v,"trial","parent","case" if specific else "mode","strength",*(["intent","prediction"] if {"intent","prediction"} & v.keys() else []))
            parent=v["parent"];need(s["budget"]>0,"BUDGET_EXHAUSTED")
            prior=rows(parent);need(scored(s,parent),"TEST_PARENT_FIRST")
            depth=1 if parent==BASE else s["candidates"][parent]["depth"]+1
            need(depth<=DEPTH,"DEPTH_LIMIT")
            intent,prediction=claims(v)
            r=revise(a,prior,v["case"],v["strength"]) if specific else edit(a,prior,v["mode"],v["strength"])
            cid=secrets.token_hex(12)
            c=dict(id=cid,parent=parent,depth=depth,mode="case" if specific else v["mode"],case=v.get("case"),strength=v["strength"],intent=intent,prediction=prediction,
                   candidateSha256=binding(r),tested=False)
            save(p/(cid+".f16"),b"".join(r.values()))
            s["candidates"][cid]=c;s["budget"]-=1;commit(name)
            return dict(trial=tid,**c,budget=s["budget"],rows=public_rows(a,r))
        if name=="model.compare":
            exact(v,"trial","left","right")
            def side(k):
                r=rows(k);need(scored(s,k),"TEST_FIRST")
                return dict(id=k,metrics=measure(a,r)[0],candidateSha256=binding(r))
            left=side(v["left"]);right=side(v["right"])
            return dict(trial=tid,left=left,right=right,delta={k:round(n-left["metrics"][k],8) for k,n in right["metrics"].items()})
        if name=="model.rollback":
            exact(v,"trial");need(s["undo"],"AT_BASE")
            s["active"]=s["undo"].pop();rows(s["active"]);commit(name)
            return summary(s)
        if name=="model.read":
            exact(v,"trial","id","case");cid=v["id"];r=rows(cid);c=s["candidates"].get(cid,{})
            need(scored(s,cid),"TEST_FIRST")
            result=evidence(a,cid,c,r);need(result["measured"],"NO_NATIVE_MEASUREMENT")
            data=pilot_data()["arms"][result["measuredArm"]]
            for item in data["prose"]+data["nativeDetails"]:
                if item["id"]==v["case"]:
                    return dict(id=cid,trial=tid,receiptSha256=data["receiptSha256"],measured=True,case=item)
            raise ValueError("UNKNOWN_CASE")
        exact(v,"trial","id")
        cid=v["id"];r=rows(cid);c=s["candidates"].get(cid,{})
        if name=="model.test":
            m,d=measure(a,r)
            if not scored(s,cid):c["tested"]=True;commit(name)
            return dict(id=cid,trial=tid,candidateSha256=binding(r),metrics=m,source="real activations, extrapolated next token",
                        forecast=c.get("prediction"),intent=c.get("intent"))
        need(scored(s,cid),"TEST_FIRST")
        if name=="model.xray":
            result=evidence(a,cid,c,r)
            parent=c.get("parent",BASE)
            report=xray(a,outside(),r,rows(parent),pilot_data(),result.get("measuredArm"))
            return dict(trial=tid,id=cid,candidateSha256=binding(r),parent=parent,**report)
        if name=="model.evidence":return dict(trial=tid,**evidence(a,cid,c,r))
        need(name=="model.branch" and cid!=s["active"],"ALREADY_ACTIVE")
        s["undo"].append(s["active"]);s["active"]=cid;commit(name)
        return summary(s)
def main():
    start=time.perf_counter()
    try:
        b=sys.stdin.buffer.read(8193);need(0<len(b)<=8192,"REQUEST_SIZE")
        reply=dict(ok=True,code="OK",value=act(parse(b)))
    except Exception as exc:
        reason=str(exc)
        reply=dict(ok=False,code=reason if re.fullmatch("[A-Z_]{3,60}",reason) else "INVALID_OR_UNAVAILABLE",value=None)
    reply["wallMs"]=round((time.perf_counter()-start)*1000,3)
    sys.stdout.buffer.write(canon(reply)+b"\n")
if __name__=="__main__":main()
