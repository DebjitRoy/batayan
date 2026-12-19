# Batayan Bengali Blog

A client-rendered React MVP for a Bengali blog with home page, section listings, searchable index, post details, comments, and a simple admin flow.

Section bodies support English and Bengali typing. Bengali mode offers Google Input Tools transliteration suggestions for Romanized words; the current word is sent to Google.

## Setup

npm install
npm run dev

Vite proxies `/api` to production by default. For the local backend, set
`$env:VITE_API_BASE_URL = "http://localhost:4100/api"` before starting Vite.

## Test

npm test

## Prod link
https://d2ou81s2ipgc0n.cloudfront.net

## Deployment

### AWS S3 and CloudFront

Use a private S3 bucket for the React build and CloudFront for HTTPS, routing, and API proxying.

#### One-time AWS setup

- Keep "Block all public access" enabled; do not enable S3 static website hosting.
- Use the S3 REST endpoint as the CloudFront origin, configure Origin Access Control, and apply its bucket policy.
- Set CloudFront's default root object to `index.html` and redirect HTTP to HTTPS.
- Add the API origin `7kr60cpdt5.execute-api.us-east-1.amazonaws.com` with no origin path. Add a `/api/*` behavior above `*`, disable caching, forward query strings, and do not forward the viewer `Host` header.
- For React Router routes, configure CloudFront custom error responses for `403` and `404` to return `/index.html` with status `200` and a low TTL. This fallback does not replace uploading the JavaScript and CSS assets.

#### Deploy from Windows PowerShell

Run this from the repository root. It uploads assets first, verifies each asset referenced by the build exists in S3, and only then publishes `index.html`. It deliberately omits `--delete` so old hashed assets or unrelated bucket objects are not removed. If any step fails, the new HTML is not published.

```powershell
$Bucket = "batayan-web-prod"
$DistributionId = "E1SKIR1J0X07R"
$SiteUrl = "https://d2ou81s2ipgc0n.cloudfront.net"

npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Build failed; deployment stopped." }

$index = Get-Content .\dist\index.html -Raw
$assetKeys = @([regex]::Matches($index, '(?:src|href)="(/assets/[^"]+)"') |
  ForEach-Object { $_.Groups[1].Value.TrimStart('/') })
if ($assetKeys.Count -eq 0) { throw "No Vite assets found in dist\index.html." }

foreach ($key in $assetKeys) {
  $relativePath = $key -replace '/', '\'
  if (-not (Test-Path (Join-Path .\dist $relativePath))) {
    throw "Build references a missing local file: $key"
  }
}

aws s3 sync .\dist "s3://$Bucket" --exclude "index.html" --cache-control "public,max-age=31536000,immutable"
if ($LASTEXITCODE -ne 0) { throw "Asset upload failed; index.html was not published." }

foreach ($key in $assetKeys) {
  aws s3api head-object --bucket $Bucket --key $key --query ContentLength --output text | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "S3 is missing required asset: $key" }
}

aws s3 cp .\dist\index.html "s3://$Bucket/index.html" --cache-control "no-cache"
if ($LASTEXITCODE -ne 0) { throw "index.html upload failed." }

$invalidationId = aws cloudfront create-invalidation --distribution-id $DistributionId --paths '/*' --query 'Invalidation.Id' --output text
if ($LASTEXITCODE -ne 0) { throw "CloudFront invalidation failed." }
aws cloudfront wait invalidation-completed --distribution-id $DistributionId --id $invalidationId
if ($LASTEXITCODE -ne 0) { throw "CloudFront invalidation did not complete." }

$homeResult = curl.exe --fail --silent --show-error --output NUL --write-out "%{http_code} %{content_type}" "$SiteUrl/"
if ($LASTEXITCODE -ne 0 -or $homeResult -notmatch '^200 text/html') { throw "Homepage verification failed: $homeResult" }
foreach ($key in $assetKeys) {
  $assetResult = curl.exe --fail --silent --show-error --output NUL --write-out "%{http_code} %{content_type}" "$SiteUrl/$key"
  if ($LASTEXITCODE -ne 0 -or $assetResult -notmatch '^200 ') { throw "Asset verification failed: $key ($assetResult)" }
  if ($key.EndsWith(".js") -and $assetResult -notmatch '^200 (application|text)/javascript') {
    throw "JavaScript asset has an unexpected content type: $key ($assetResult)"
  }
  if ($key.EndsWith(".css") -and $assetResult -notmatch '^200 text/css') {
    throw "CSS asset has an unexpected content type: $key ($assetResult)"
  }
}
Write-Host "Deployment completed and verified."
```

Note: image files in post data are served from the public bucket `https://bengali-blog-static-uploads.s3.amazonaws.com`.
