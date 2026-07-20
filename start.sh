#!/bin/bash
echo "Installing dependencies..."
npm install
echo "Building the frontend..."
npm run build
echo "Starting the server..."
node server.js
