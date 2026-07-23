using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;

public static class AgentCliBuild
{
    public static void PerformBuild()
    {
        var output = ReadArgument("-buildOutput") ?? DefaultOutput();
        var scenes = EditorBuildSettings.scenes
            .Where(scene => scene.enabled)
            .Select(scene => scene.path)
            .ToArray();

        if (scenes.Length == 0)
            throw new InvalidOperationException("No enabled scenes are configured in Build Settings.");

        var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
        {
            scenes = scenes,
            locationPathName = output,
            target = EditorUserBuildSettings.activeBuildTarget,
            options = BuildOptions.None
        });

        if (report.summary.result != BuildResult.Succeeded)
            throw new InvalidOperationException($"Build failed: {report.summary.result} ({report.summary.totalErrors} errors)");
    }

    private static string ReadArgument(string name)
    {
        var args = Environment.GetCommandLineArgs();
        var index = Array.IndexOf(args, name);
        return index >= 0 && index + 1 < args.Length ? args[index + 1] : null;
    }

    private static string DefaultOutput()
    {
        var extension = EditorUserBuildSettings.activeBuildTarget switch
        {
            BuildTarget.StandaloneWindows or BuildTarget.StandaloneWindows64 => ".exe",
            BuildTarget.Android => ".apk",
            _ => string.Empty
        };
        return Path.Combine("Builds", EditorUserBuildSettings.activeBuildTarget.ToString(), PlayerSettings.productName + extension);
    }
}
