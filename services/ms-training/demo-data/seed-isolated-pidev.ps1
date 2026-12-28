Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-RequiredEnvironment {
    if ($env:RESCUEOPS_DEMO_ISOLATED_ACK -cne 'ISOLATED-DATABASE-ONLY') {
        throw 'Confirmez d’abord la base isolée avec RESCUEOPS_DEMO_ISOLATED_ACK=ISOLATED-DATABASE-ONLY.'
    }
    if ([string]::IsNullOrWhiteSpace($env:RESCUEOPS_DEMO_API_BASE)) { throw 'RESCUEOPS_DEMO_API_BASE est requis.' }
    $uri = [Uri]$env:RESCUEOPS_DEMO_API_BASE
    if (-not $uri.IsLoopback -or $uri.Scheme -notin @('http', 'https') -or $uri.Port -in @(18080, 8086)) {
        throw 'La cible doit être une instance locale isolée, distincte du ms-training 8086 et du Gateway 18080.'
    }
    foreach ($name in @('RESCUEOPS_DEMO_TRAINER_TOKEN', 'RESCUEOPS_DEMO_LEARNER_A_TOKEN', 'RESCUEOPS_DEMO_LEARNER_B_TOKEN', 'RESCUEOPS_DEMO_ADMIN_TOKEN')) {
        if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) { throw "$name est requis et doit appartenir à un compte de démonstration existant." }
    }
}

function Get-TokenSubject([string]$token) {
    $parts = $token.Split('.')
    if ($parts.Length -lt 2) { throw 'Un jeton de démonstration n’a pas le format JWT attendu.' }
    $payload = $parts[1].Replace('-', '+').Replace('_', '/')
    switch ($payload.Length % 4) { 2 { $payload += '==' } 3 { $payload += '=' } 0 { } default { throw 'Le jeton JWT est illisible.' } }
    $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($payload)) | ConvertFrom-Json
    $subject = [string]$json.sub
    $parsed = [Guid]::Empty
    if (-not [Guid]::TryParse($subject, [ref]$parsed)) { throw 'Le sub du compte apprenant existant doit être un UUID pour les certifications.' }
    return $subject
}

function Invoke-Ms6([string]$method, [string]$path, [string]$token, $body = $null) {
    $request = @{
        Uri = $env:RESCUEOPS_DEMO_API_BASE.TrimEnd('/') + $path
        Method = $method
        Headers = @{ Authorization = "Bearer $token"; Accept = 'application/json' }
        TimeoutSec = 30
    }
    if ($null -ne $body) {
        $request.ContentType = 'application/json; charset=utf-8'
        $request.Body = ConvertTo-Json -InputObject $body -Depth 40 -Compress
    }
    try { return Invoke-RestMethod @request }
    catch { throw "Échec de l’appel MS6 $method $path. La réponse et les jetons sont volontairement masqués." }
}

function Get-AllManagedFormations([string]$token) {
    $page = 0
    $all = [System.Collections.Generic.List[object]]::new()
    do {
        $result = Invoke-Ms6 'GET' "/api/trainings/formations/gestion?page=$page&size=100" $token
        foreach ($formation in $result.content) { $all.Add($formation) }
        $page++
    } while (-not $result.last)
    return $all
}

function New-ConditionalScenario($course, [int]$courseNumber) {
    $situation1 = @{
        titre = 'Évaluation initiale'; consigne = $course.scenarioInitial; pointsMax = 10
        actions = @(
            @{ libelle = 'Sécuriser et organiser la réponse'; feedback = 'Le premier périmètre et les responsabilités sont explicités.'; points = 10; transitionType = 'SITUATION'; situationCibleOrdre = 2 },
            @{ libelle = 'Demander un renfort spécialisé'; feedback = 'Le besoin d’appui est pris en compte, mais la coordination reste à préciser.'; points = 8; transitionType = 'SITUATION'; situationCibleOrdre = 3 }
        )
    }
    $situation2 = @{
        titre = 'Prioriser les moyens'; consigne = $course.branchA; pointsMax = 20
        actions = @(
            @{ libelle = 'Analyser les besoins et répartir les moyens'; feedback = 'Les moyens sont affectés selon les priorités opérationnelles.'; points = 20; transitionType = 'SITUATION'; situationCibleOrdre = 4 },
            @{ libelle = 'Clore après stabilisation'; feedback = 'La stabilité est vérifiée, mais le bilan détaillé reste à préparer.'; points = 12; transitionType = 'FIN'; situationCibleOrdre = $null }
        )
    }
    $situation3 = @{
        titre = 'Coordination renforcée'; consigne = $course.branchB; pointsMax = 15
        actions = @(
            @{ libelle = 'Conclure avec un point de situation'; feedback = 'Les faits disponibles sont transmis avec les limites connues.'; points = 12; transitionType = 'FIN'; situationCibleOrdre = $null },
            @{ libelle = 'Consolider les informations avant le bilan'; feedback = 'La vérification soutient une transmission plus complète.'; points = 15; transitionType = 'SITUATION'; situationCibleOrdre = 4 }
        )
    }
    $situation4 = @{
        titre = 'Bilan opérationnel'; consigne = $course.final; pointsMax = 20
        actions = @(
            @{ libelle = 'Valider le bilan et les suites'; feedback = 'Les rôles, les risques et les suites sont repris dans le bilan.'; points = 20; transitionType = 'FIN'; situationCibleOrdre = $null },
            @{ libelle = 'Transmettre un bilan partiel'; feedback = 'Le bilan signale clairement les éléments encore à confirmer.'; points = 5; transitionType = 'FIN'; situationCibleOrdre = $null }
        )
    }
    return @{
        titre = "Exercice conditionnel · $($course.title)"
        description = $course.scenarioDescription
        niveau = [Math]::Min(5, [Math]::Max(1, $courseNumber))
        situations = @($situation1, $situation2, $situation3, $situation4)
    }
}

function Submit-Qcm([string]$token, $evaluation, $course, [bool]$pass) {
    $answers = @()
    for ($questionIndex = 0; $questionIndex -lt $evaluation.questions.Count; $questionIndex++) {
        $question = $evaluation.questions[$questionIndex]
        $definition = $course.questions[$questionIndex]
        $correctIndex = -1
        $wrongIndex = -1
        for ($index = 0; $index -lt $definition.options.Count; $index++) {
            if ($definition.options[$index].correct -and $correctIndex -lt 0) { $correctIndex = $index }
            if (-not $definition.options[$index].correct -and $wrongIndex -lt 0) { $wrongIndex = $index }
        }
        $selectedIndex = if ($pass) { $correctIndex } else { $wrongIndex }
        if ($selectedIndex -lt 0 -or $selectedIndex -ge $question.options.Count) { throw 'Le QCM de démonstration ne correspond pas à son manifeste.' }
        $answers += @{ questionId = $question.id; optionId = $question.options[$selectedIndex].id }
    }
    return Invoke-Ms6 'POST' "/api/trainings/evaluations/$($evaluation.id)/passer" $token @{ reponses = $answers }
}

function Invoke-SimulationPath([string]$token, [string]$revisionId, [bool]$branchB, [bool]$leaveInProgress) {
    $state = Invoke-Ms6 'POST' "/api/trainings/simulations/$revisionId/executions" $token
    $stepsAnswered = 0
    while ($null -ne $state.situationCourante) {
        if ($stepsAnswered -ge 8) { throw 'Le parcours de démonstration dépasse la borne de sécurité.' }
        $actionIndex = if ($stepsAnswered -eq 0 -and $branchB) { 1 } else { 0 }
        if ($actionIndex -ge $state.situationCourante.actions.Count) { throw 'Le scénario publié ne contient pas l’action prévue pour ce parcours.' }
        $situationId = $state.situationCourante.id
        $actionId = $state.situationCourante.actions[$actionIndex].id
        $state = Invoke-Ms6 'POST' "/api/trainings/simulations/executions/$($state.executionId)/reponses" $token @{
            situationId = $situationId
            actionId = $actionId
        }
        $stepsAnswered++
        if ($leaveInProgress -and $stepsAnswered -eq 1) { break }
    }
    return $state
}

Assert-RequiredEnvironment
$trainerToken = $env:RESCUEOPS_DEMO_TRAINER_TOKEN
$learnerAToken = $env:RESCUEOPS_DEMO_LEARNER_A_TOKEN
$learnerBToken = $env:RESCUEOPS_DEMO_LEARNER_B_TOKEN
$adminToken = $env:RESCUEOPS_DEMO_ADMIN_TOKEN
$learnerAId = Get-TokenSubject $learnerAToken
$learnerBId = Get-TokenSubject $learnerBToken

# Toutes les autorisations sont testées avant le premier POST.
$null = Invoke-Ms6 'GET' '/api/trainings/formations/gestion?page=0&size=1' $trainerToken
$null = Invoke-Ms6 'GET' '/api/trainings/me/inscriptions?page=0&size=1' $learnerAToken
$null = Invoke-Ms6 'GET' '/api/trainings/me/inscriptions?page=0&size=1' $learnerBToken
$null = Invoke-Ms6 'GET' '/api/trainings/formations/gestion?page=0&size=1' $adminToken

$manifestPath = Join-Path $PSScriptRoot 'catalogue-pidev.json'
$manifest = Get-Content -Raw -Encoding utf8 $manifestPath | ConvertFrom-Json
$titles = @($manifest.courses | ForEach-Object { $manifest.titlePrefix + $_.title })
$existing = Get-AllManagedFormations $adminToken
$collisions = @($existing | Where-Object { $titles -contains $_.titre })
if ($collisions.Count -gt 0) {
    throw 'Une ou plusieurs formations PIDEV existent déjà. Le script ne modifie ni ne supprime les données; préparez une nouvelle base isolée.'
}

$createdCount = 0
for ($courseIndex = 0; $courseIndex -lt $manifest.courses.Count; $courseIndex++) {
    $course = $manifest.courses[$courseIndex]
    $title = $manifest.titlePrefix + $course.title
    $formation = Invoke-Ms6 'POST' '/api/trainings/formations' $trainerToken @{
        titre = $title
        prerequis = $course.prerequisites
        scenarioSimulation = $course.scenarioDescription
        niveauSimulation = [Math]::Min(5, [Math]::Max(1, $courseIndex + 1))
    }
    $dateA = [DateTime]::UtcNow.Date.AddDays(14 + $courseIndex).ToString('yyyy-MM-ddTHH:mm:ssZ')
    $dateB = [DateTime]::UtcNow.Date.AddDays(42 + $courseIndex).ToString('yyyy-MM-ddTHH:mm:ssZ')
    $sessionA = Invoke-Ms6 'POST' "/api/trainings/formations/$($formation.id)/sessions" $trainerToken @{ dateDebut = $dateA; capacite = 16 }
    $sessionB = Invoke-Ms6 'POST' "/api/trainings/formations/$($formation.id)/sessions" $trainerToken @{ dateDebut = $dateB; capacite = 16 }
    $null = Invoke-Ms6 'POST' "/api/trainings/formations/$($formation.id)/publier" $trainerToken @{}

    $questions = @($course.questions | ForEach-Object { @{ enonce = $_.prompt; options = @($_.options | ForEach-Object { @{ texte = $_.text; correcte = [bool]$_.correct } }) } })
    $evaluation = Invoke-Ms6 'POST' "/api/trainings/formations/$($formation.id)/evaluations" $trainerToken @{
        scoreMinimal = 65
        questions = $questions
    }
    $draft = Invoke-Ms6 'POST' "/api/trainings/formations/$($formation.id)/simulations" $trainerToken (New-ConditionalScenario $course ($courseIndex + 1))
    $scenario = Invoke-Ms6 'POST' "/api/trainings/simulations/$($draft.scenarioKey)/publier" $trainerToken @{}

    $null = Invoke-Ms6 'POST' "/api/trainings/sessions/$($sessionA.id)/inscriptions" $learnerAToken @{}
    $null = Invoke-Ms6 'POST' "/api/trainings/sessions/$($sessionB.id)/inscriptions" $learnerBToken @{}

    # Les tentatives gardent leurs scores calculés par le serveur; seules les réponses sont choisies ici.
    $evaluationA = Invoke-Ms6 'GET' "/api/trainings/evaluations/$($evaluation.id)" $learnerAToken
    $resultA = Submit-Qcm $learnerAToken $evaluationA $course $true
    $passB = ($courseIndex % 2 -eq 0)
    $evaluationB = Invoke-Ms6 'GET' "/api/trainings/evaluations/$($evaluation.id)" $learnerBToken
    $resultB = Submit-Qcm $learnerBToken $evaluationB $course $passB

    $expiry = [DateTime]::UtcNow.Date.AddYears(1).ToString('yyyy-MM-dd')
    if ($resultA.reussie) {
        $null = Invoke-Ms6 'POST' '/api/trainings/certifications' $trainerToken @{
            evaluationId = $evaluation.id; titulaireUserId = $learnerAId; valideJusquAu = $expiry
        }
    }
    if ($resultB.reussie) {
        $null = Invoke-Ms6 'POST' '/api/trainings/certifications' $trainerToken @{
            evaluationId = $evaluation.id; titulaireUserId = $learnerBId; valideJusquAu = $expiry
        }
    }

    $null = Invoke-SimulationPath $learnerAToken $scenario.id $false $false
    $partialB = ($courseIndex -eq 2)
    $null = Invoke-SimulationPath $learnerBToken $scenario.id $true $partialB
    $createdCount++
}

$adminPage = Get-AllManagedFormations $adminToken
$adminDemoCount = @($adminPage | Where-Object { $_.titre -like ($manifest.titlePrefix + '*') }).Count
if ($adminDemoCount -ne $createdCount) { throw 'La vérification admin n’a pas retrouvé toutes les formations de démonstration.' }

Write-Output "Jeu PIDEV ajouté dans l’instance isolée : $createdCount formations, sessions, QCM, scénarios conditionnels, tentatives et certifications calculés par les API."
Write-Output 'Les réponses et scores restent ceux calculés par ms-training; aucun compte utilisateur n’a été créé.'
