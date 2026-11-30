param([int]$LauncherId, [int]$ChildId, [long]$ControlValue = 0, [switch]$KillLauncher,
 [switch]$CleanupChild, [long]$CreatedAfter = 0, [long]$CreatedBefore = 0, [string]$ExpectedCommand = '')
$ErrorActionPreference = 'Stop'
# Test-only external observer. Handles pin process identity throughout observation.
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class NativeObserver {
 [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint a,bool i,int p);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
 [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
 [DllImport("kernel32.dll", SetLastError=true)] static extern bool DuplicateHandle(IntPtr p,IntPtr h,IntPtr t,out IntPtr d,uint a,bool i,uint o);
 [DllImport("kernel32.dll", SetLastError=true)] static extern bool IsProcessInJob(IntPtr p,IntPtr j,out bool b);
 [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateProcess(IntPtr p,uint c);
 [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr p,uint ms);
 [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr p,int c,IntPtr b,int n,out int r);
 [DllImport("ntdll.dll")] static extern int NtQueryObject(IntPtr h,int c,IntPtr b,int n,out int r);
 [DllImport("ntdll.dll")] static extern int NtCompareObjects(IntPtr a,IntPtr b);
 [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr p,out long c,out long e,out long k,out long u);
 static void Check(bool b) { if(!b) throw new Exception("native observation failed"); }
 sealed class Entry { public IntPtr Value; public int Type; }
 static List<Entry> Handles(IntPtr p) {
  int size=65536, ret;
  while(true) {
   IntPtr b=Marshal.AllocHGlobal(size);
   try {
    int s=NtQueryInformationProcess(p,51,b,size,out ret);
    if(s<0) { if(size>=16777216) throw new Exception("handle snapshot failed"); size*=2; continue; }
    long count=Marshal.ReadIntPtr(b).ToInt64();
    Check(count>=0 && count<(size-2*IntPtr.Size)/(3*IntPtr.Size+16));
    var list=new List<Entry>();
    for(int i=0;i<count;i++) {
     int offset=2*IntPtr.Size+i*(3*IntPtr.Size+16);
     list.Add(new Entry { Value=Marshal.ReadIntPtr(b,offset), Type=Marshal.ReadInt32(b,offset+3*IntPtr.Size+4) });
    }
    return list;
   } finally { Marshal.FreeHGlobal(b); }
  }
 }
 static string Kind(IntPtr h) {
  int ret; IntPtr b=Marshal.AllocHGlobal(4096);
  try {
   Check(NtQueryObject(h,2,b,4096,out ret)>=0);
   return Marshal.PtrToStringUni(Marshal.ReadIntPtr(b,IntPtr.Size),Marshal.ReadInt16(b)/2);
  } finally { Marshal.FreeHGlobal(b); }
 }
 public static string Run(int launcher,int child,long controlValue,bool kill) {
  IntPtr l=OpenProcess(0x1|0x40|0x400|0x100000,false,launcher);
  IntPtr c=OpenProcess(0x1|0x40|0x400|0x100000,false,child);
  Check(l!=IntPtr.Zero && c!=IntPtr.Zero);
  try {
   Check(WaitForSingleObject(l,0)==258 && WaitForSingleObject(c,0)==258);
   int jobs=0,childJobs=0,childControl=0; bool membership=false,launcherOutside=false;
   int jobType=-1,controlType=-1; var unsupported=new List<int>();
   foreach(Entry raw in Handles(l)) {
    if(raw.Value.ToInt64()==controlValue) controlType=raw.Type;
    IntPtr h; if(!DuplicateHandle(l,raw.Value,GetCurrentProcess(),out h,0,false,2)) {
     int error=Marshal.GetLastWin32Error();
     if(error!=50) throw new Exception("launcher handle duplication error " + error);
     unsupported.Add(raw.Type); continue;
    }
    try { if(Kind(h)=="Job") {
     jobs++; jobType=raw.Type; bool inside,outside;
     Check(IsProcessInJob(c,h,out inside)); Check(IsProcessInJob(l,h,out outside));
     membership|=inside; launcherOutside|=!outside;
    }} finally { CloseHandle(h); }
   }
   Check(jobType>=0);
   // ERROR_NOT_SUPPORTED handles cannot hide a Job or the exact control object:
   // kernel object type indices come from the native snapshot, not from fd guesses.
   foreach(int type in unsupported) Check(type!=jobType && (controlValue==0 || type!=controlType));
   IntPtr control=IntPtr.Zero;
   if(controlValue!=0) { Check(controlType>=0); Check(DuplicateHandle(l,new IntPtr(controlValue),GetCurrentProcess(),out control,0,false,2)); }
   try { foreach(Entry raw in Handles(c)) {
    if(raw.Type==jobType) childJobs++;
    if(control==IntPtr.Zero || raw.Type!=controlType) continue;
    IntPtr h; if(!DuplicateHandle(c,raw.Value,GetCurrentProcess(),out h,0,false,2)) throw new Exception("child control-type handle duplication error " + Marshal.GetLastWin32Error());
    try { if(NtCompareObjects(h,control)==0) childControl++; } finally { CloseHandle(h); }
   }} finally { if(control!=IntPtr.Zero) CloseHandle(control); }
   // All duplicated Job handles are closed BEFORE launcher death.
   bool dead=false;
   if(kill) {
    Check(TerminateProcess(l,99)); Check(WaitForSingleObject(l,5000)==0); dead=WaitForSingleObject(c,2000)==0;
    // Exact held child handle only: clean an observed orphan without PID-based kills.
    if(!dead) { Check(TerminateProcess(c,98)); Check(WaitForSingleObject(c,5000)==0); }
   }
   return "{\"launcherJobs\":"+jobs+",\"childJobHandles\":"+childJobs+",\"childControlHandles\":"+childControl+",\"member\":"+membership.ToString().ToLowerInvariant()+",\"launcherOutside\":"+launcherOutside.ToString().ToLowerInvariant()+",\"childExited\":"+dead.ToString().ToLowerInvariant()+"}";
  } finally {
   // Failure of observation must never abandon the exact child under test.
   if(kill) {
    if(WaitForSingleObject(l,0)==258) { Check(TerminateProcess(l,97)); Check(WaitForSingleObject(l,5000)==0); }
    if(WaitForSingleObject(c,0)==258) { Check(TerminateProcess(c,97)); Check(WaitForSingleObject(c,5000)==0); }
   }
   CloseHandle(c); CloseHandle(l);
  }
 }
 public static string Cleanup(int child,long after,long before,string expected) {
  IntPtr p=OpenProcess(0x1|0x400|0x100000,false,child); Check(p!=IntPtr.Zero);
  try {
   long created,exit,kernel,user; Check(GetProcessTimes(p,out created,out exit,out kernel,out user));
   Check(created>=after && created<=before && expected.Length>0);
   IntPtr b=Marshal.AllocHGlobal(65536);
   try {
    int ret; Check(NtQueryInformationProcess(p,60,b,65536,out ret)>=0);
    string cmd=Marshal.PtrToStringUni(Marshal.ReadIntPtr(b,IntPtr.Size),Marshal.ReadInt16(b)/2);
    Check(cmd==expected);
   } finally { Marshal.FreeHGlobal(b); }
   if(WaitForSingleObject(p,0)==258) Check(TerminateProcess(p,96));
   Check(WaitForSingleObject(p,5000)==0);
   return "{\"identityCheckedCleanup\":true}";
  } finally { CloseHandle(p); }
 }
}
'@
if ($CleanupChild) { [NativeObserver]::Cleanup($ChildId, $CreatedAfter, $CreatedBefore, $ExpectedCommand) }
else { [NativeObserver]::Run($LauncherId, $ChildId, $ControlValue, $KillLauncher.IsPresent) }
