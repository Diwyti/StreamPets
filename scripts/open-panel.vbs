Option Explicit
Dim shell, url
Set shell = CreateObject("WScript.Shell")
If WScript.Arguments.Count <> 1 Then WScript.Quit 1
url = WScript.Arguments(0)
If Left(url, 17) <> "http://127.0.0.1:" Then WScript.Quit 1
shell.Run url, 1, False
