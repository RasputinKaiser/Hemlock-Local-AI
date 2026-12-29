"""Application-study transport with a strictly bounded resident sequence.

Use the checked service, custody, timer, hardware checks and child process
containment unchanged. Only attach a template and format to the selected model.
"""
import hashlib, importlib.util, json, os, re, sys
from pathlib import Path

ADAPTER="685ca66ebb08aef26294014a0dd98b52bfd34df78e17121982f9bb572308cc7c"
path=Path(__file__).resolve().with_name("typed_runtime.py")
if hashlib.sha256(path.read_bytes()).hexdigest()!=ADAPTER:
    raise RuntimeError("Transport dependency changed")
spec=importlib.util.spec_from_file_location("private_types",path)
typed=importlib.util.module_from_spec(spec)
spec.loader.exec_module(typed)
guard,must=typed.guard,typed.must
engines={"qwen4":"qwen4","liquid3":"liquid3","maple":"maple-final"}
wires={"qwen4":"object","liquid3":"object","maple":"object"}
def config():
    return dict(controller=typed.BASE,adapter=typed.sha(Path(__file__)),engines=engines,wires=wires,
        underlying=ADAPTER,template=typed.TEMPLATE,maxPhases=5)
def phase(before,agent):
    must(agent in engines,"Unapproved model")
    current=before+[agent] if not before or before[-1]!=agent else before[:]
    must(current[0]=="qwen4" and len(current)<=5 and current.count("qwen4")<=2 and
        ("qwen4" not in current[1:-1]) and len(current)-current.count("qwen4")<=3,
        "Unapproved load order")
    return current

def install():
    launch=guard.server_command
    request=guard.request
    guard.server_command=lambda a,p:typed.argv(launch(a,p),engines[a])
    class Fleet(guard.Service):
        def infer(self,msg):
            a=msg.get("agent")
            arm=msg.get("arm")
            prep=msg.get("prepare")
            must(a in engines and arm==wires[a] and msg.get("maxTokens")==128 and
                type(prep) is bool,"Wrong deployment")
            must((prep and not self.sink["loads"] and a=="qwen4" and not msg["messages"]) or
                (not prep and self.sink["loads"] and self.sink["calls"]<120),"Wrong preparation or limit")
            prior=[e["agent"] for e in self.sink["loads"]]
            after=phase(prior,a)
            if prior and prior==after:
                must(self.hot==a and self.child and self.child.poll() is None,"Resident process lost")
            self.sink["fleet"]=config()
            audit=self.sink.setdefault("fleetCalls",[])
            def issue(port,key,route,body=None,timeout=3):
                if body is not None:
                    must(route=="/v1/chat/completions" and body["model"]==guard.MODELS[a]["alias"],"Request changed")
                    body=typed.payload(body,arm)
                    audit.append(dict(agent=a,pid=self.child.pid,arm=arm,format=body.get("response_format")))
                return request(port,key,route,body,timeout)
            guard.request=issue
            try:
                result=super().infer(msg)
                must([e["agent"] for e in self.sink["loads"]]==after,"Unplanned load")
                return dict(**result,arm=arm)
            finally:
                guard.request=request
    guard.Service=Fleet

def offline():
    def never(*args,**kwargs):raise RuntimeError("Unexpected launch")
    guard.exclusive=guard.supervise=guard.request=guard.subprocess.Popen=guard.workstation=never
    for model in engines.values(): typed.config(model)
    valid=["qwen4","liquid3","maple","liquid3","qwen4"]
    before=[]
    for a in valid: before=phase(before,a)
    must(valid==before,"Wrong order")
    for prev,a in [(before,"liquid3"),([],"maple"),(["qwen4"],"alien"),
                   (["qwen4","maple","liquid3","maple"],"liquid3")]:
        try:phase(prev,a)
        except RuntimeError:continue
        raise AssertionError("Invalid order accepted")
    install()
    for a in engines:
        args=guard.server_command(a,40006)
        must(("--chat-template-file" in args)==(a=="maple"),"Leaked template")
    print(json.dumps(config()))

if __name__=="__main__":
    try:
        if sys.argv[1:]==["--offline"]:offline()
        else:
            must(len(sys.argv)==4 and sys.argv[1]=="--reviewed" and
                re.fullmatch("[0-9a-f]{32}",sys.argv[2]) and os.name=="nt","Use reviewed Windows entry")
            run,pin=sys.argv[2:]
            f=guard.OUT/run/"format-plan.json"
            must(f.is_file() and f.resolve()==f and f.stat().st_nlink==1 and typed.sha(f)==pin,"Plan mismatch")
            p=json.loads(f.read_text("utf8"))
            must(p["runtime"]==config() and p["run"]==run and p["schema"]=="hemlock.mixed-cohort/1","Wrong deployment")
            install()
            sys.argv=[sys.argv[0],"--owned-session",run]
            guard.main()
    except Exception as e:
        guard.emit(stage="blocked",error=str(e) if type(e) is RuntimeError else type(e).__name__)
        sys.exit(2)
