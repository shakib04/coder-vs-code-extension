export type ChatRole = 'user' | 'assistant';

export type ChatEntry = {
    format?: 'text' | 'html';
    role: ChatRole;
    text: string;
};

export type AgentActivityEntry = {
    label: string;
    detail: string;
};

export type AgentSessionSnapshot = {
    prompt: string;
    statusText: string;
    isRunning: boolean;
    selectedFiles: string[];
    history: ChatEntry[];
    chatActivity: AgentActivityEntry[];
    agentActivity: AgentActivityEntry[];
};

type SessionListener = (snapshot: AgentSessionSnapshot) => void;

export class AgentSession {
    private prompt = '';
    private statusText = 'Ready';
    private isRunning = false;
    private selectedFiles: string[] = [];
    private history: ChatEntry[] = [
        {
            role: 'assistant',
            text: 'Describe a change, bug fix, or refactor and I will keep working through it.'
        }
    ];
    private chatActivity: AgentActivityEntry[] = [
        {
            label: 'Chat ready',
            detail: 'Ask a question and the reply will appear here.'
        }
    ];
    private agentActivity: AgentActivityEntry[] = [
        {
            label: 'Session ready',
            detail: 'Open a file, write a prompt, and send a task to the agent.'
        }
    ];
    private listeners = new Set<SessionListener>();

    subscribe(listener: SessionListener) {
        this.listeners.add(listener);
        listener(this.getSnapshot());

        return () => {
            this.listeners.delete(listener);
        };
    }

    getSnapshot(): AgentSessionSnapshot {
        return {
            prompt: this.prompt,
            statusText: this.statusText,
            isRunning: this.isRunning,
            selectedFiles: [...this.selectedFiles],
            history: [...this.history],
            chatActivity: [...this.chatActivity],
            agentActivity: [...this.agentActivity]
        };
    }

    setPrompt(prompt: string) {
        this.prompt = prompt;
        this.emit();
    }

    clearPrompt() {
        this.prompt = '';
        this.emit();
    }

    setSelectedFiles(selectedFiles: string[]) {
        this.selectedFiles = [...selectedFiles];
        this.emit();
    }

    clearSelectedFiles() {
        this.selectedFiles = [];
        this.emit();
    }

    setRunning(isRunning: boolean, statusText?: string) {
        this.isRunning = isRunning;
        if (statusText) {
            this.statusText = statusText;
        } else if (!isRunning) {
            this.statusText = 'Ready';
        }
        this.emit();
    }

    setStatus(statusText: string) {
        this.statusText = statusText;
        this.emit();
    }

    addUserMessage(text: string) {
        this.history.push({ role: 'user', text, format: 'text' });
        this.trimHistory();
        this.emit();
    }

    addAssistantMessage(text: string, format: 'text' | 'html' = 'text') {
        this.history.push({ role: 'assistant', text, format });
        this.trimHistory();
        this.emit();
    }

    addChatActivity(label: string, detail: string) {
        this.chatActivity.unshift({ label, detail });
        this.trimChatActivity();
        this.emit();
    }

    addAgentActivity(label: string, detail: string) {
        this.agentActivity.unshift({ label, detail });
        this.trimAgentActivity();
        this.emit();
    }

    private trimHistory() {
        const maxEntries = 30;
        if (this.history.length > maxEntries) {
            this.history = this.history.slice(this.history.length - maxEntries);
        }
    }

    private trimChatActivity() {
        const maxEntries = 12;
        if (this.chatActivity.length > maxEntries) {
            this.chatActivity = this.chatActivity.slice(0, maxEntries);
        }
    }

    private trimAgentActivity() {
        const maxEntries = 12;
        if (this.agentActivity.length > maxEntries) {
            this.agentActivity = this.agentActivity.slice(0, maxEntries);
        }
    }

    private emit() {
        const snapshot = this.getSnapshot();
        for (const listener of this.listeners) {
            listener(snapshot);
        }
    }
}
