"""usage: ~/venv/bin/python3 re/timer_run.py   (needs re/mem0.bin)
MIDAS' own timer code out of DEMO.EXE with a correct 8254 and a screen of 70.086 or 59.94 Hz: the refresh it measures, and how many tick callbacks it makes per second when it is started
as the demo does (0x1d1c7: 70000 mHz, display sync on, callback before the retrace)."""
import sys,struct,os
from unicorn import *; from unicorn.x86_const import *
MEM=os.path.join(os.path.dirname(os.path.abspath(__file__)),'mem0.bin'); MEASURE,START,ISR,NO_RETRACE=0x2bb68,0x2be5c,0x2b6c4,0x1060c4
PIT=1193182.0
def run(hz,lines,secs=3.0):
    mu=Uc(UC_ARCH_X86,UC_MODE_32); mu.mem_map(0,0x5000000)
    mu.mem_write(0,open(MEM,'rb').read()[:0x3000000])
    G=0x4800000; mu.mem_write(G,(struct.pack('<HHBBBB',0xffff,0,0,0x93,0xcf,0)*0x2000)); 
    CSS=0xfff8; mu.mem_write(G+(CSS&~7),struct.pack('<HHBBBB',0xffff,0,0,0x9b,0xcf,0))
    mu.reg_write(UC_X86_REG_GDTR,(0,G,0xffff,0))
    for r,v in ((UC_X86_REG_SS,0x10),(UC_X86_REG_DS,0x10),(UC_X86_REG_ES,0x10),(UC_X86_REG_CS,CSS)): mu.reg_write(r,v)
    mu.mem_write(NO_RETRACE,struct.pack('<I',0))
    st=dict(t=0.0,start=0.0,lat=None,hi=False,mode=3,lo=None,due=None,n=0); P=1/hz; vr=2*P/lines
    def rin(uc,port,size,u):
        st['t']+=1e-6
        if port==0x3da: return 8 if st['t']%P>P-vr else 0
        if port==0x40:
            n=int((st['t']-st['start'])*PIT); c=(65536-n*2)&0xffff if st['lat'] is None else st['lat']; v=(c>>8 if st['hi'] else c)&255; st['hi']=not st['hi']; return v
        return 0
    def rout(uc,port,size,val,u):
        st['t']+=1e-6; val&=255
        if port==0x43:
            st['hi']=False
            if val&0x30==0: st['lat']=(65536-int((st['t']-st['start'])*PIT)*2)&0xffff
            else: st['mode']=val>>1&7; st['lat']=None; st['lo']=None
        elif port==0x40:
            if st['lo'] is None: st['lo']=val
            else:
                c=(val<<8|st['lo']) or 65536; st['lo']=None; st['start']=st['t']; st['due']=st['t']+c/PIT if st['mode']==0 else None
    mu.hook_add(UC_HOOK_INSN,rin,None,1,0,UC_X86_INS_IN); mu.hook_add(UC_HOOK_INSN,rout,None,1,0,UC_X86_INS_OUT)
    CB=0x4700000; CNT=0x4700100; mu.mem_write(CB,b'\xff\x05'+struct.pack('<I',CNT)+b'\xc3'); STOP=0x4700200; ESP=0x4600000; OUT=0x4700300
    def code(uc,a,sz,u):
        st['t']+=1e-8
        b=uc.mem_read(a,2)
        if b[0]==0xff and (b[1]>>3)&7==3:     # call far [old handler]: skipped (the flags pushed before it are taken off)
            uc.reg_write(UC_X86_REG_ESP,uc.reg_read(UC_X86_REG_ESP)+4); uc.reg_write(UC_X86_REG_EIP,a+sz)
    mu.hook_add(UC_HOOK_CODE,code)
    def call(f,*args):
        mu.mem_write(ESP,struct.pack('<%dI'%(1+len(args)),STOP,*args)); mu.reg_write(UC_X86_REG_ESP,ESP); mu.emu_start(f,STOP); 
    call(MEASURE,OUT); m=struct.unpack('<I',mu.mem_read(OUT,4))[0]
    call(START,70000,1,CB,0,0)
    t0=st['t']
    while st['t']-t0<secs:
        st['t']=max(st['t'],st['due']); st['due']=None
        mu.mem_write(ESP-12,struct.pack('<III',STOP,CSS,0x202)); mu.reg_write(UC_X86_REG_ESP,ESP-12); mu.emu_start(ISR,STOP)
        if st['due'] is None: print('no reload'); break
    n=struct.unpack('<I',mu.mem_read(CNT,4))[0]; return m,n/(st['t']-t0)
for hz,l in ((25175000/800/449,449),(25175000/800/525,525)): print('screen %.3f Hz: measured %d mHz, %.3f tick callbacks per second'%((hz,)+run(hz,l)))
