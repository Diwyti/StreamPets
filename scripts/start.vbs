Option Explicit
Dim fs, shell, root, runtime, command
Set fs = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
root = fs.GetParentFolderName(fs.GetParentFolderName(WScript.ScriptFullName))
runtime = root & "\runtime\node.exe"
If Not fs.FileExists(runtime) Then
    MsgBox "StreamPets: runtime\node.exe is missing. Extract the entire ZIP first.", 48, "StreamPets"
    WScript.Quit 1
End If
command = Chr(34) & runtime & Chr(34) & " " & Chr(34) & root & "\supervisor.cjs" & Chr(34)
If WScript.Arguments.Count = 0 Then command = command & " --open"
shell.CurrentDirectory = root
shell.Run command, 0, False
