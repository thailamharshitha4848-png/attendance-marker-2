# QuickCheck Native PowerShell Web Server (Zero External Dependencies)
# Runs on Windows out-of-the-box without Node.js or Python!

$port = 3000
$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:${port}/"
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
    Write-Host ""
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host "  ⚡ QuickCheck Attendance App is Running!" -ForegroundColor Cyan
    Write-Host "  🌐 Open URL: http://localhost:${port}" -ForegroundColor Yellow
    Write-Host "  (Press Ctrl+C in this window to stop the server)" -ForegroundColor Gray
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "Error starting server on port ${port} : $_" -ForegroundColor Red
    exit 1
}

$dataDir = Join-Path $PSScriptRoot "data"
$publicDir = Join-Path $PSScriptRoot "public"
$membersFile = Join-Path $dataDir "members.json"
$attendanceFile = Join-Path $dataDir "attendance.json"

if (!(Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir | Out-Null }

function Get-ContentAsJson($path, $fallback) {
    if (!(Test-Path $path)) {
        $fallback | ConvertTo-Json -Depth 10 | Set-Content $path -Encoding UTF8
        return $fallback
    }
    try {
        $content = Get-Content $path -Raw -Encoding UTF8
        if ([string]::IsNullOrWhiteSpace($content)) { return $fallback }
        return $content | ConvertFrom-Json
    } catch {
        return $fallback
    }
}

function Save-Json($path, $data) {
    $json = $data | ConvertTo-Json -Depth 10
    Set-Content $path $json -Encoding UTF8
}

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        $url = $request.Url.AbsolutePath
        $method = $request.HttpMethod

        # Enable CORS
        $response.Headers.Add("Access-Control-Allow-Origin", "*")
        $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        $response.Headers.Add("Access-Control-Allow-Headers", "Content-Type")

        if ($method -eq "OPTIONS") {
            $response.StatusCode = 200
            $response.Close()
            continue
        }

        # API Routes
        if ($url -eq "/api/members") {
            if ($method -eq "GET") {
                $members = Get-ContentAsJson $membersFile @()
                $json = $members | ConvertTo-Json -Depth 5
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.ContentType = "application/json"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
            elseif ($method -eq "POST") {
                $reader = New-Object System.IO.StreamReader($request.InputStream, $request.ContentEncoding)
                $body = $reader.ReadToEnd() | ConvertFrom-Json

                $members = Get-ContentAsJson $membersFile @()
                $id = "MEM-" + (100 + $members.Count + 1)

                $nameParts = $body.name.Trim().Split(" ")
                $avatar = if ($nameParts.Count -gt 1) {
                    ($nameParts[0][0] + $nameParts[-1][0]).ToString().ToUpper()
                } else {
                    $body.name.Trim().Substring(0, [Math]::Min(2, $body.name.Trim().Length)).ToUpper()
                }

                $newMember = [PSCustomObject]@{
                    id = $id
                    name = $body.name.Trim()
                    role = if ($body.role) { $body.role.Trim() } else { "Team Member" }
                    department = if ($body.department) { $body.department.Trim() } else { "General" }
                    avatar = $avatar
                }

                $members += $newMember
                Save-Json $membersFile $members

                $json = $newMember | ConvertTo-Json
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.StatusCode = 201
                $response.ContentType = "application/json"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
        }
        elseif ($url -like "/api/members/*" -and $method -eq "DELETE") {
            $id = $url.Replace("/api/members/", "")
            $members = Get-ContentAsJson $membersFile @()
            $filtered = $members | Where-Object { $_.id -ne $id }
            Save-Json $membersFile $filtered

            $json = '{"message":"Member deleted successfully"}'
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.ContentType = "application/json"
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
        }
        elseif ($url -eq "/api/attendance") {
            if ($method -eq "GET") {
                $dateParam = $request.QueryString["date"]
                if ([string]::IsNullOrEmpty($dateParam)) {
                    $dateParam = (Get-Date).ToString("yyyy-MM-dd")
                }
                $allAttendance = Get-ContentAsJson $attendanceFile @{}
                
                $records = @{}
                if ($allAttendance.PSObject.Properties[$dateParam]) {
                    $records = $allAttendance.$dateParam
                }

                $resObj = [PSCustomObject]@{
                    date = $dateParam
                    records = $records
                }
                $json = $resObj | ConvertTo-Json -Depth 5
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.ContentType = "application/json"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
            elseif ($method -eq "POST") {
                $reader = New-Object System.IO.StreamReader($request.InputStream, $request.ContentEncoding)
                $body = $reader.ReadToEnd() | ConvertFrom-Json

                $allAttendance = Get-ContentAsJson $attendanceFile @{}
                $date = $body.date
                $memberId = $body.memberId
                $status = $body.status

                if (-not $allAttendance.$date) {
                    $allAttendance | Add-Member -NotePropertyName $date -NotePropertyValue ([PSCustomObject]@{}) -Force
                }

                $timeStr = (Get-Date).ToString("hh:mm:ss tt")

                if ($status -eq "unmarked") {
                    $allAttendance.$date.PSObject.Properties.Remove($memberId)
                } else {
                    $rec = [PSCustomObject]@{
                        status = $status
                        timestamp = $timeStr
                    }
                    $allAttendance.$date | Add-Member -NotePropertyName $memberId -NotePropertyValue $rec -Force
                }

                Save-Json $attendanceFile $allAttendance

                $json = '{"success":true}'
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.ContentType = "application/json"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
        }
        elseif ($url -eq "/api/attendance/bulk") {
            if ($method -eq "POST") {
                $reader = New-Object System.IO.StreamReader($request.InputStream, $request.ContentEncoding)
                $body = $reader.ReadToEnd() | ConvertFrom-Json

                $allAttendance = Get-ContentAsJson $attendanceFile @{}
                $date = $body.date
                $status = $body.status
                $memberIds = $body.memberIds

                if (-not $allAttendance.$date) {
                    $allAttendance | Add-Member -NotePropertyName $date -NotePropertyValue ([PSCustomObject]@{}) -Force
                }

                $timeStr = (Get-Date).ToString("hh:mm:ss tt")

                foreach ($id in $memberIds) {
                    if ($status -eq "unmarked") {
                        $allAttendance.$date.PSObject.Properties.Remove($id)
                    } else {
                        $rec = [PSCustomObject]@{
                            status = $status
                            timestamp = $timeStr
                        }
                        $allAttendance.$date | Add-Member -NotePropertyName $id -NotePropertyValue $rec -Force
                    }
                }

                Save-Json $attendanceFile $allAttendance

                $json = '{"success":true}'
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.ContentType = "application/json"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
        }
        elseif ($url -eq "/api/export") {
            $dateParam = $request.QueryString["date"]
            if ([string]::IsNullOrEmpty($dateParam)) {
                $dateParam = (Get-Date).ToString("yyyy-MM-dd")
            }

            $members = Get-ContentAsJson $membersFile @()
            $allAttendance = Get-ContentAsJson $attendanceFile @{}
            $dateLog = $allAttendance.$dateParam

            $csv = "Member ID,Full Name,Role,Department,Status,Time Marked`n"

            foreach ($m in $members) {
                $mId = $m.id
                $rec = if ($dateLog) { $dateLog.$mId } else { $null }
                $st = if ($rec) { $rec.status.ToUpper() } else { "UNMARKED" }
                $tm = if ($rec) { $rec.timestamp } else { "N/A" }
                $csv += "`"$($m.id)`",`"$($m.name)`",`"$($m.role)`",`"$($m.department)`",`"$st`",`"$tm`"`n"
            }

            $buffer = [System.Text.Encoding]::UTF8.GetBytes($csv)
            $response.ContentType = "text/csv"
            $response.Headers.Add("Content-Disposition", "attachment; filename=`"QuickCheck_Attendance_${dateParam}.csv`"")
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
        }
        else {
            # Static File Serving
            $filePath = Join-Path $publicDir ($url.TrimStart('/'))
            if ($url -eq "/" -or !(Test-Path $filePath) -or (Test-Path $filePath -PathType Container)) {
                $filePath = Join-Path $publicDir "index.html"
            }

            if (Test-Path $filePath) {
                $bytes = [System.IO.File]::ReadAllBytes($filePath)
                $ext = [System.IO.Path]::GetExtension($filePath).ToLower()

                switch ($ext) {
                    ".html" { $response.ContentType = "text/html" }
                    ".css"  { $response.ContentType = "text/css" }
                    ".js"   { $response.ContentType = "application/javascript" }
                    ".json" { $response.ContentType = "application/json" }
                    ".png"  { $response.ContentType = "image/png" }
                    ".jpg"  { $response.ContentType = "image/jpeg" }
                    ".svg"  { $response.ContentType = "image/svg+xml" }
                    default { $response.ContentType = "application/octet-stream" }
                }

                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            } else {
                $response.StatusCode = 404
            }
        }

        $response.Close()
    } catch {
        # Listener loop continue
    }
}
