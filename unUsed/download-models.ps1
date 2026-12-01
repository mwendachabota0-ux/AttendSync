# Download face-api.js models
Write-Host "📥 Downloading face-api.js models..." -ForegroundColor Blue

$modelsDir = "client\public\models"
$baseUrl = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@latest/model/"

$models = @(
    "ssd_mobilenetv1_model-weights_manifest.json",
    "ssd_mobilenetv1_model-shard1", 
    "ssd_mobilenetv1_model-shard2",
    "face_landmark_68_model-weights_manifest.json",
    "face_landmark_68_model-shard1",
    "face_landmark_68_model-shard2", 
    "face_recognition_model-weights_manifest.json",
    "face_recognition_model-shard1",
    "face_recognition_model-shard2",
    "face_recognition_model-shard3",
    "face_recognition_model-shard4",
    "face_recognition_model-shard5",
    "face_recognition_model-shard6",
    "face_recognition_model-shard7",
    "face_recognition_model-shard8"
)

# Create models directory if it doesn't exist
if (-not (Test-Path $modelsDir)) {
    New-Item -ItemType Directory -Path $modelsDir -Force
}

foreach ($model in $models) {
    $url = $baseUrl + $model
    $outputPath = Join-Path $modelsDir $model
    
    Write-Host "Downloading $model..." -ForegroundColor Yellow
    
    try {
        # Use Invoke-WebRequest with timeout
        Invoke-WebRequest -Uri $url -OutFile $outputPath -TimeoutSec 30 -ErrorAction Stop
        Write-Host "✅ Downloaded $model" -ForegroundColor Green
    }
    catch {
        Write-Host "❌ Failed to download $model : $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host "📦 Model download completed!" -ForegroundColor Blue
Write-Host "Please restart the client application to use the new models." -ForegroundColor Cyan
