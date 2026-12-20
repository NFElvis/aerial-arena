// Windows only. The wrapper is already in a non-inheritable kill-on-close
// job before starting the CLI. If the controller dies its input pipe closes.
// No process lookup by name, PID sweep, shell interpolation or desktop window.
using System;
using System.Text;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.IO;

class SeatJob {
    [StructLayout(LayoutKind.Sequential)] struct Basic {
        public long User, Total;
        public uint Flags;
        public UIntPtr Min, Max;
        public uint Count;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
    }
    [StructLayout(LayoutKind.Sequential)] struct Extended {
        public Basic Base;
        public ulong ReadOps, WriteOps, OtherOps, BytesIn, BytesOut, OtherBytes;
        public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
    }
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool SetInformationJobObject(IntPtr job,int info,ref Extended limit,int size);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);

    static string Quote(string value) {
        var result = new StringBuilder("\"");
        int n=0;
        foreach(char c in value) {
            if(c=='\\') { n++; continue; }
            result.Append('\\', c=='"' ? 2*n+1 : n);
            result.Append(c); n=0;
        }
        return result.Append('\\',2*n).Append('"').ToString();
    }
    static int Main(string[] args) {
        try {
            var job=CreateJobObject(IntPtr.Zero,null);
            var rule=new Extended();
            rule.Base.Flags=0x2000;
            if(job==IntPtr.Zero || !SetInformationJobObject(job,9,ref rule,Marshal.SizeOf(rule)) ||
               !AssignProcessToJobObject(job,Process.GetCurrentProcess().Handle)) {
                Console.Error.WriteLine("AA_JOB_UNAVAILABLE "+Marshal.GetLastWin32Error());
                return 121;
            }
            // A single base64 line avoids console code page and stdin ambiguity.
            var line=Console.ReadLine();
            if(line==null)return 122;
            byte[] prompt=Convert.FromBase64String(line);
            var start=new ProcessStartInfo();
            start.FileName=args[0];
            start.Arguments=String.Join(" ",Array.ConvertAll(args,Quote),1,args.Length-1);
            start.UseShellExecute=false;
            start.CreateNoWindow=true;
            start.RedirectStandardInput=true;
            start.WorkingDirectory=Environment.CurrentDirectory;
            using(var child=Process.Start(start)) {
                var watch=new Thread(delegate(){
                    try { while(Console.ReadLine()!=null){} } catch {}
                    Environment.Exit(123);
                });
                watch.IsBackground=true;
                watch.Start();
                try {
                    child.StandardInput.BaseStream.Write(prompt,0,prompt.Length);
                    child.StandardInput.BaseStream.Close();
                } catch(IOException) {}
                child.WaitForExit();
                return child.ExitCode;
            }
        } catch(Exception ex) {
            Console.Error.WriteLine("AA_JOB_FAILED "+ex.GetType().Name);
            return 124;
        }
    }
}
