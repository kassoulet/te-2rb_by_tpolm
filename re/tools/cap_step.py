"""cap_step.py CKPT T1 N OUT.npz [STEP=1] : short reference recording of the ORIGINAL at another picture rate.
Resumes a golden_ff checkpoint ('state' = re/state.bin, the start of the demo), plays 7 clock ticks per picture until tick T1, then STEP ticks per picture for N pictures.
Every recorded picture = raw 640x480 buffer, 256x3 DAC (6 bits), clock tick, order, row, rand() state, PALLO phase, flash scale.
COUNT=1: also counts the instructions of the recorded pictures' last one (printed). Compare with the port: tools/ratecheck.py OUT.npz.
Example (S5 to S6, picture 1362 = tick 9534): python3 cap_step.py ../golden_ff/ckpt/ckpt_135.bin 9534 30 ~/tmp/claude/s6.npz"""
from unicorn.x86_const import *
import sys,os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import emucore as E,struct,json,bisect,re,time,numpy as np
from unicorn import *
CK,T1,NP,OUT=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]; STEP=int(sys.argv[5]) if len(sys.argv)>5 else 1
if CK=='state':
    st=E.load_snapshot(E.HERE+'/state.bin'); S=dict(n=0,ticks=0,pal=[(i&63,)*3 for i in range(256)],pi=0,pc=0); skip=[False]
else:
    st=E.load_snapshot(CK); S=st['extra']['S']; skip=[True]
    for r,v in st['extra']['seg'].items(): E.mu.reg_write(E.R(r),v)
E.mu.reg_write(E.R('EIP'),st['regs']['EIP'])
XM=json.load(open(E.HERE+'/xm_times.json'))['rows']; XT=[r[2] for r in XM]
CLK=0x10efa0
def rd(a): return struct.unpack('<I',bytes(E.mu.mem_read(a,4)))[0]
def rf(a): return struct.unpack('<f',bytes(E.mu.mem_read(a,4)))[0]
def musicpos():
    r=XM[max(0,bisect.bisect_right(XT,S['ticks']/70.0)-1)]
    E.mu.mem_write(0x121d00,struct.pack('<I',r[1])); E.mu.mem_write(0x121d04,struct.pack('<I',r[0]))
    esp=E.ireg('ESP'); ret=rd(esp); E.w('ESP',esp+4); E.mu.reg_write(E.R('EIP'),ret)
E.mu.hook_add(UC_HOOK_CODE,lambda *a:musicpos(),begin=0x280c0,end=0x280c0)
pal=[list(p) for p in S['pal']]; pi=[S['pi']]; pc=[S['pc']]
def _out(uc,port,size,val,_):
    if port==0x3c8: pi[0]=val&255; pc[0]=0
    elif port==0x3c9:
        pal[pi[0]][pc[0]]=val&63; pc[0]+=1
        if pc[0]==3: pc[0]=0; pi[0]=(pi[0]+1)&255
E.mu.hook_add(UC_HOOK_INSN,_out,None,1,0,UC_X86_INS_OUT)
fbs=[];pals=[];tk=[];fl=[]; t0=time.time(); ic=[0]; hk=[None]
def present(uc,a,sz,_):
    if skip[0]: skip[0]=False; return
    if E.ireg('EDI')!=640*480: return
    t=S['ticks']
    if t>=T1:
        fbs.append(np.frombuffer(bytes(E.mu.mem_read(0x20000000,640*480)),np.uint8).copy()); pals.append(np.array(pal,np.uint8))
        tk.append([t,rd(0x10f0b8),rd(0x10f0b4),rd(0x105f4c)]); fl.append([rf(0x122644),rf(0x10f0e4)])
    if hk[0] is not None: print('instructions per picture',ic[0],flush=True)
    if len(fbs)>=NP: uc.emu_stop(); return
    if os.environ.get('COUNT')=='1' and len(fbs)==NP-1: hk[0]=uc.hook_add(UC_HOOK_CODE,lambda *a:ic.__setitem__(0,ic[0]+1))
    d=STEP if t>=T1 else 7; S['ticks']+=d; E.mu.mem_write(CLK,struct.pack('<I',(rd(CLK)+d)&0xffffffff))
for l in open(E.HERE+'/code.dis'):
    m=re.match(r'([0-9a-f]+):\trep movs DWORD PTR es',l)
    if m: a=int(m.group(1),16)+2; E.mu.hook_add(UC_HOOK_CODE,present,begin=a,end=a)
E.run(E.ireg('EIP'),int(1e13))
np.savez_compressed(OUT,fb=np.array(fbs),pal=np.array(pals),tk=np.array(tk,np.int64),fl=np.array(fl,np.float64))
print(OUT,'pictures',len(fbs),'ticks',tk[0][0] if tk else None,tk[-1][0] if tk else None,'%.0f s'%(time.time()-t0),flush=True)
