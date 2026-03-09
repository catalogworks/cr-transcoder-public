export const logSystemLimits = async () => {
  try {
    // Get POSIX resource limits
    const limitChecks = [
      "ulimit -n", // file descriptors
      "ulimit -u", // max user processes
      "ulimit -s", // stack size
      "ulimit -v", // virtual memory
      "ulimit -m", // max memory size
    ];

    const limits = await Promise.all(
      limitChecks.map(async (cmd) => {
        const proc = Bun.spawn(["bash", "-c", cmd], {
          stdout: "pipe",
        });
        const output = await new Response(proc.stdout).text();
        return { cmd, value: output.trim() };
      }),
    );

    console.log(
      "POSIX resource limits:",
      limits.reduce(
        (acc, { cmd, value }) => ({
          // biome-ignore lint/performance/noAccumulatingSpread: <explanation>
          ...acc,
          [cmd.split(" ")[1]]: value,
        }),
        {},
      ),
    );

    // get current proc stats using procfs if available
    try {
      const procStats = {
        status: await Bun.file("/proc/self/status").text(),
        limits: await Bun.file("/proc/self/limits").text(),
        loadavg: await Bun.file("/proc/loadavg").text(),
      };

      // parse values
      const threadCount = procStats.status.match(/Threads:\s+(\d+)/)?.[1];
      const vmSize = procStats.status.match(/VmSize:\s+(\d+)/)?.[1];
      const vmRSS = procStats.status.match(/VmRSS:\s+(\d+)/)?.[1];

      console.log("Process stats:", {
        threads: threadCount,
        virtualMemoryKB: vmSize,
        residentMemoryKB: vmRSS,
        loadAverage: procStats.loadavg.split(" ")[0],
      });

      // log specific limits we care about
      const limitMatches = {
        maxProcesses: procStats.limits.match(/Max processes:\s+(\d+)/)?.[1],
        maxThreads: procStats.limits.match(/Max threads:\s+(\d+)/)?.[1],
        maxFileSize: procStats.limits.match(/Max file size:\s+(\d+)/)?.[1],
        maxFiles: procStats.limits.match(/Max open files:\s+(\d+)/)?.[1],
      };

      console.log("Process limits:", limitMatches);
    } catch (error) {
      console.error("Failed to get procfs stats:", error);
    }

    // count current ffmpeg processes
    const psProc = Bun.spawn(
      ["bash", "-c", "ps -o nlwp,pid,args | grep ffmpeg | grep -v grep"],
      {
        stdout: "pipe",
      },
    );

    const psOutput = await new Response(psProc.stdout).text();

    // Define interface for FFmpeg process info
    interface FFmpegProcess {
      pid: string;
      threadCount: number;
      command: string;
    }

    // parse ps output to get thread count per FFmpeg process
    const ffmpegProcesses: FFmpegProcess[] = psOutput
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [nlwp, pid, ...args] = line.trim().split(/\s+/);
        return {
          pid,
          threadCount: Number.parseInt(nlwp, 10),
          command: args.join(" "),
        };
      });

    // Calculate total threads and format output
    const totalThreads = ffmpegProcesses.reduce(
      (sum, proc) => sum + proc.threadCount,
      0,
    );

    console.log("FFmpeg processes:", {
      count: ffmpegProcesses.length,
      totalThreads,
      processes: ffmpegProcesses,
    });
  } catch (error) {
    console.error("Failed to get system limits:", error);
  }
};
