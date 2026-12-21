Add-Type -AssemblyName System.Speech

$recognizer = New-Object System.Speech.Recognition.SpeechRecognitionEngine
$recognizer.SetInputToDefaultAudioDevice()

# ---------------------------------------------------------------
# PHRASE-ONLY GRAMMAR (No dictation — prevents noise false-positives)
# ---------------------------------------------------------------
$choices = New-Object System.Speech.Recognition.Choices

# Core wake words
$choices.Add("jarvis")
$choices.Add("ultron")
$choices.Add("jarvis stop")
$choices.Add("ultron stop")
$choices.Add("jarvis cancel")
$choices.Add("ultron cancel")

# Greetings
$choices.Add("hey jarvis")
$choices.Add("hey ultron")
$choices.Add("hello jarvis")
$choices.Add("hello ultron")
$choices.Add("ok jarvis")
$choices.Add("ok ultron")
$choices.Add("yo jarvis")
$choices.Add("yo ultron")

# Wake up commands
$choices.Add("wake up jarvis")
$choices.Add("wake up ultron")
$choices.Add("wake up")

# Switch persona
$choices.Add("switch to ultron")
$choices.Add("switch to jarvis")
$choices.Add("activate ultron")
$choices.Add("activate jarvis")

# Agentic Voice Commands: Prices
$choices.Add("jarvis compare prices")
$choices.Add("jarvis compare price")
$choices.Add("jarvis find best price")
$choices.Add("ultron compare prices")

# Agentic Voice Commands: Projects
$choices.Add("jarvis check my projects")
$choices.Add("jarvis check projects")
$choices.Add("jarvis show my code")
$choices.Add("ultron inspect my projects")

# Agentic Voice Commands: Email
$choices.Add("jarvis check my email")
$choices.Add("jarvis check my emails")
$choices.Add("jarvis check email")
$choices.Add("jarvis check emails")
$choices.Add("jarvis read email")
$choices.Add("jarvis read emails")
$choices.Add("jarvis read my email")
$choices.Add("jarvis read my emails")
$choices.Add("jarvis open email")
$choices.Add("jarvis open emails")
$choices.Add("jarvis open inbox")
$choices.Add("jarvis any new messages")
$choices.Add("jarvis any new emails")
$choices.Add("ultron check email")
$choices.Add("ultron check emails")
$choices.Add("ultron read email")
$choices.Add("ultron read emails")

# Diagnostics, System & Battery (JARVIS-OS)
$choices.Add("jarvis check system")
$choices.Add("jarvis check system diagnostics")
$choices.Add("jarvis check ram")
$choices.Add("jarvis check battery")
$choices.Add("jarvis status report")
$choices.Add("jarvis search the web")
$choices.Add("ultron check system diagnostics")
$choices.Add("ultron status report")

# Atmospheric Weather Radar (wttr.in)
$choices.Add("jarvis what is the weather")
$choices.Add("jarvis check the weather")
$choices.Add("jarvis weather report")
$choices.Add("jarvis what is the temperature")
$choices.Add("ultron what is the weather")

# Desktop & Media Control
$choices.Add("jarvis open chrome")
$choices.Add("jarvis open spotify")
$choices.Add("jarvis open code")
$choices.Add("jarvis open terminal")
$choices.Add("jarvis play music")
$choices.Add("jarvis pause music")
$choices.Add("jarvis next song")
$choices.Add("jarvis skip song")
$choices.Add("jarvis volume up")
$choices.Add("jarvis volume down")
$choices.Add("jarvis mute")

# Common conversational
$choices.Add("jarvis show reminders")
$choices.Add("jarvis show memories")
$choices.Add("ultron show reminders")
$choices.Add("ultron show memories")
$choices.Add("yes")
$choices.Add("no")
$choices.Add("stop")
$choices.Add("cancel")
$choices.Add("thank you")
$choices.Add("goodbye")

$builder = New-Object System.Speech.Recognition.GrammarBuilder
$builder.Append($choices)
$grammar = New-Object System.Speech.Recognition.Grammar($builder)

# Use ONLY phrase grammar
$recognizer.LoadGrammar($grammar)

$confidenceThreshold = 0.28

Write-Host "NATIVE_LISTENER_ONLINE"

while ($true) {
    try {
        $result = $recognizer.Recognize(10000)
        if ($result -and $result.Text -and $result.Confidence -ge $confidenceThreshold) {
            $text = $result.Text.Trim()
            Write-Host "HEARD:$text"
            [Console]::Out.Flush()
        }
    } catch {
        Start-Sleep -Milliseconds 200
    }
}
