"""Read-only queries on host-pinned data after trial authorization."""
import copy
def check(ok):
    if not ok: raise ValueError('Unsupported or unverified research evidence')

def opportunity(study, goal, depth):
    check(type(goal) is str and goal in study['reports'] and type(depth) is int and depth in (1,2))
    return copy.deepcopy(study['reports'][goal][str(depth)])

def divergence(study, baseReceipt, editedReceipt, case):
    check(type(case) is str and case in ('oar','bench','chalk','tins'))
    def read(arm):
        key=arm['candidateSha256']
        check(key in study['measured'])
        row=study['measured'][key]
        check(row['model']==arm['childSha256'] and row['receipt']==arm['receiptSha256'])
        story=row['stories'][case]
        check(story['pin']==arm['files'][case+'.json'])
        return story
    check(baseReceipt['candidateSha256']==study['original']!=editedReceipt['candidateSha256'])
    a,b=read(baseReceipt),read(editedReceipt)
    check(a['input']==b['input'])
    u,v=a['tokens'],b['tokens']
    n=next((i for i,(x,y) in enumerate(zip(u,v)) if x!=y),min(len(u),len(v)))
    kind='same' if u==v else 'length' if n==min(len(u),len(v)) else 'token'
    def side(d):
        t=d['tokens']
        return dict(firstDifferentId=t[n] if n<len(t) else None,window=t[max(0,n-4):n+5],
                    count=len(t),stop=d['stop'],textSha256=d['text'],fileSha256=d['pin'])
    return dict(case=case,kind=kind,sharedTokens=n,inputSha256=a['input'],original=side(a),edited=side(b),
                touchesEditedRow=(u[n] in study['editable'] or v[n] in study['editable']) if kind=='token' else None,
                limit='Recorded greedy token divergence. No causal attribution or writing-quality score.')
