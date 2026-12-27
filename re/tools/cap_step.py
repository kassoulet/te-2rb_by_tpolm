"""cap_step.py OUTDIR PRE T1:N [T1:N ...] : short reference recordings of the ORIGINAL at one picture per clock tick, several in one run.
Starts at re/state.bin (the start of the demo), draws one picture per PRE clock ticks (fewer to land on T1), and N pictures at 1 tick each from every tick T1 on.
OUTDIR/tT1.npz, every recorded picture = raw 640x480 buffer, 256x3 DAC (6 bits), clock tick, order, row, rand() state, PALLO phase, flash scale; plus `all` = [tick, order, row, PALLO phase]
of every picture since the start, which the port needs because trails, grain and flash go per picture, and `hz`.
HZ (environment) = clock ticks per second, one per refresh of the 640x480 mode (re/timer_run.py): 59.94 if not given.
COUNT=1: also counts the instructions of each recording's last picture (printed). Compare with the port: tools/ratecheck.py OUTDIR/*.npz.
Example (S0 to S1): python3 cap_step.py ~/tmp/claude/te2rb 60 712:30"""
from unicorn.x86_const import *
import sys,os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import emucore as E,struct,json,bisect,re,time,numpy as np
from unicorn import *
OUT,PRE=sys.argv[1],int(sys.argv[2]); WIN=[tuple(map(int,a.split(':'))) for a in sys.argv[3:]]; HZ=float(os.environ.get('HZ') or 25175000/(800*525)); os.makedirs(OUT,exist_ok=True)
st=E.load_snapshot(E.HERE+'/state.bin'); S=dict(ticks=0,pal=[(i&63,)*3 for i in range(256)],pi=0,pc=0)
E.mu.reg_write(E.R('EIP'),st['regs']['EIP'])
XM=json.load(open(E.HERE+'/xm_times.json'))['rows']; XT=[r[2] for r in XM]
CLK=0x10efa0
def rd(a): return struct.unpack('<I',bytes(E.mu.mem_read(a,4)))[0]
def rf(a): return struct.unpack('<f',bytes(E.mu.mem_read(a,4)))[0]
def musicpos():
    r=XM[max(0,bisect.bisect_right(XT,S['ticks']/HZ)-1)]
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
fbs=[];pals=[];tk=[];fl=[];al=[]; t0=time.time(); ic=[0]; hk=[None]
def present(uc,a,sz,_):
    if E.ireg('EDI')!=640*480: return
    t=S['ticks']; T1,N=WIN[0]; al.append([t,rd(0x10f0b8),rd(0x10f0b4),rf(0x122644)])
    if t>=T1:
        fbs.append(np.frombuffer(bytes(E.mu.mem_read(0x20000000,640*480)),np.uint8).copy()); pals.append(np.array(pal,np.uint8))
        tk.append([t,rd(0x10f0b8),rd(0x10f0b4),rd(0x105f4c)]); fl.append([rf(0x122644),rf(0x10f0e4)])
    if hk[0] is not None: uc.hook_del(hk[0]); hk[0]=None; print('instructions per picture',ic[0],flush=True); ic[0]=0
    if len(fbs)>=N:
        np.savez_compressed('%s/t%05d.npz'%(OUT,T1),fb=np.array(fbs),pal=np.array(pals),tk=np.array(tk,np.int64),fl=np.array(fl,np.float64),all=np.array(al,np.float64),hz=HZ)
        print('t%05d'%T1,'pictures',N,'last tick',t,'%.0f s'%(time.time()-t0),flush=True)
        WIN.pop(0); [x.clear() for x in (fbs,pals,tk,fl)]
        if not WIN: uc.emu_stop(); return
        T1,N=WIN[0]
    if os.environ.get('COUNT')=='1' and len(fbs)==N-1: hk[0]=uc.hook_add(UC_HOOK_CODE,lambda *a:ic.__setitem__(0,ic[0]+1))
    d=1 if t>=T1 else min(PRE,T1-t); S['ticks']+=d; E.mu.mem_write(CLK,struct.pack('<I',(rd(CLK)+d)&0xffffffff))
for l in open(E.HERE+'/code.dis'):
    m=re.match(r'([0-9a-f]+):\trep movs DWORD PTR es',l)
    if m: a=int(m.group(1),16)+2; E.mu.hook_add(UC_HOOK_CODE,present,begin=a,end=a)
E.run(E.ireg('EIP'),int(1e13))
