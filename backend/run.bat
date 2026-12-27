@echo off
rem Carga las variables de backend\.env (copia .env.example y completa los valores).
cd /d "%~dp0"
if not exist ".env" (
  echo Falta backend\.env. Copia .env.example como .env y completa DB_PASSWORD, JWT_SECRET y ADMIN_INITIAL_PASSWORD.
  exit /b 1
)
for /f "usebackq eol=# tokens=1,* delims==" %%A in (".env") do set "%%A=%%B"
set JAVA_HOME=C:\Program Files\Java\jdk-25
set PATH=%JAVA_HOME%\bin;%PATH%
call mvnw spring-boot:run
