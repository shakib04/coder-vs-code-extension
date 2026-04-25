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
    activity: AgentActivityEntry[];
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
    private activity: AgentActivityEntry[] = [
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
            activity: [...this.activity]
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

    addActivity(label: string, detail: string) {
        this.activity.unshift({ label, detail });
        this.trimActivity();
        this.emit();
    }

    private trimHistory() {
        const maxEntries = 30;
        if (this.history.length > maxEntries) {
            this.history = this.history.slice(this.history.length - maxEntries);
        }
    }

    private trimActivity() {
        const maxEntries = 12;
        if (this.activity.length > maxEntries) {
            this.activity = this.activity.slice(0, maxEntries);
        }
    }

    private emit() {
        const snapshot = this.getSnapshot();
        for (const listener of this.listeners) {
            listener(snapshot);
        }
    }
}
