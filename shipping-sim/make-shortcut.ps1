# Creates "Bluewater shipping game.lnk" in the project folder, pointing at this copy of the game.
# Run it once on a new computer, or after moving the folder:
#   powershell -ExecutionPolicy Bypass -File shipping-sim\make-shortcut.ps1
$game = $PSScriptRoot
$root = Split-Path $game -Parent
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut((Join-Path $root 'Bluewater shipping game.lnk'))
$link.TargetPath = Join-Path $game 'index.html'
$link.WorkingDirectory = $game
$link.IconLocation = (Join-Path $game 'bluewater.ico') + ',0'
$link.Description = 'Open the Bluewater shipping game in your browser'
$link.Save()
Write-Output "Shortcut created: $(Join-Path $root 'Bluewater shipping game.lnk') -> $($link.TargetPath)"
