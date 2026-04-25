# Coder: Autonomous AI Coding Agent 🤖

**Coder** is a high-performance VS Code extension designed to be your autonomous coding partner. Unlike standard chat extensions, Coder acts as an **Agent**—capable of reading your workspace, writing consistent code, and executing terminal commands through a custom local browser-automation API.

## ✨ Key Features

* **Agentic Task Loop:** Executes multi-step coding tasks by communicating with a local LLM automation bridge.
* **Deep Workspace Integration:** Automatically gathers context from your active files and workspace structure.
* **Terminal Control:** Can run builds, tests, and git commands directly from the agentic loop.
* **Smart Sidebar:** A persistent chat and agent monitoring interface.
* **Atomic File Operations:** Uses `WorkspaceEdit` for safe, undoable code modifications across multiple files.

## 🚀 Getting Started

### Prerequisites
* Ensure your local API server is running at `http://localhost:8081/api/code`.
* The backend should be ready to handle browser-based LLM automation requests.

### Installation
1. Open this project in VS Code.
2. Run `npm install` to install dependencies.
3. Press `F5` to open the Extension Development Host.
4. Or, package it locally: `vsce package` and install the `.vsix` file.

## 🛠 Usage

1.  **Start the Agent:** Open the "Coder Agent" tab in the Activity Bar.
2.  **Give a Command:** Type a task like *"Refactor the auth logic to use JWT"* or *"Create a new React component for the navbar"*.
3.  **Approve Actions:** Watch as the agent reads files, proposes changes, and executes terminal commands.

## 🏗 Architecture

* **TypeScript:** Type-safe development for high-efficiency code.
* **Local API Bridge:** Connects VS Code to a browser-driven LLM for complex automation.
* **Modular Design:** Separated managers for File System, Terminal, and AI Client.

## 🔒 Security
Since this extension uses a local API (`localhost:8081`), your code context stays within your controlled environment.

---
**Developed by Coder Team.**