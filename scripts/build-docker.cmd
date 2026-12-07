@echo off
rem Gera o instalador e o portátil pelo WSL + Docker (veja scripts/build-docker.sh).
rem Uso, na pasta do projeto:  scripts\build-docker.cmd [dist | dist:instalador | dist:portatil]
cd /d "%~dp0.."
wsl bash ./scripts/build-docker.sh %*
