"""Approved tiny CPU experiment from the desk. Produces a private, cold-reload candidate only."""
import json,sys,time
from pathlib import Path
import torch
from tokenizers import Tokenizer
work,out,parent,want=Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]),sys.argv[4]
sys.path.insert(0,str(work))
import cedar_weight_cl_motor_dispatch_v2 as w
from pallet_bridge_outcomes_v1 import H
torch.set_num_threads(3);torch.manual_seed(821723)
assert w.digest(parent)==want
pl=json.loads((out/'plan.json').read_text()); assert pl['checkpoint_sha']==want
q=torch.load(parent,map_location='cpu',weights_only=True)
m=w.loader(w.W/'narrow-1024.pt');m.load_state_dict(q['model'])
t=Tokenizer.from_file(str(w.W/'tokenizer.json'));menu=torch.tensor([t.encode(' '+x).ids[0] for x in 'ABCD'])
# Unique seed per queue run, whole geometry distinct from the fixed desk replay source.
id=int(out.name.split('-')[-1])
e=w.corpus(w.make(782311501+id*103,12,'desk-validation'),t)
b=w.corpus(pl['rows'],t)
assert not {x['form'] for x in e}&{x['form'] for x in b}
before=w.grade(m,e,menu)
steps=110
w.fit(m,[b],menu,519392,steps)
candidate=out/'candidate.pt';h=w.save(m,candidate,want)
m2=w.loader(w.W/'narrow-1024.pt');m2.load_state_dict(torch.load(candidate,map_location='cpu',weights_only=True)['model'])
aft=w.grade(m2,e,menu)
gate=all(x['selected']>=.90*x['n'] for x in aft.values()) and all(aft[k]['selected']>=before[k]['selected']-1 for k in w.STAGES[:2])
assert w.digest(parent)==want
receipt=dict(gate=gate,steps=steps,scores=aft,before=before,candidate_sha=h,base_sha=want,
             scope='narrow Cedar motor pilot; validation changes with the queue run; no effect on active models')
H.write(out/'result.json',receipt);print(receipt,flush=True)
