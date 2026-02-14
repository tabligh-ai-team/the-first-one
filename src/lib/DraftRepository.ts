import { RocketChatAssociationModel, RocketChatAssociationRecord } from '@rocket.chat/apps-engine/definition/metadata';
import type { IPersistence, IRead } from '@rocket.chat/apps-engine/definition/accessors';

export interface JiraDraft {
    id: string;
    createdAt: number;
    updatedAt: number;
    summary: string;
    description?: string;
    labels?: string[];
    priority?: string;
    assignToMe?: boolean;
}

interface StoredDrafts {
    drafts: JiraDraft[];
}

// NOTE: apps-compiler's VM loader has an edge-case when a module has exactly one runtime export.
// Keeping a second runtime export avoids "X is not a constructor" during packaging.
export const DRAFT_REPOSITORY_RUNTIME_MARKER = 1;

function assocForUser(userId: string): RocketChatAssociationRecord {
    return new RocketChatAssociationRecord(RocketChatAssociationModel.MISC, `jira_drafts:${userId}`);
}

function newId(): string {
    // short-ish id, good enough for internal usage
    return Math.random().toString(36).slice(2, 10);
}

export class DraftRepository {
    public async list(userId: string, read: IRead): Promise<JiraDraft[]> {
        const assoc = assocForUser(userId);
        const records = await read.getPersistenceReader().readByAssociation(assoc);
        if (!records.length) {
            return [];
        }
        const stored = records[0] as StoredDrafts;
        return Array.isArray(stored?.drafts) ? stored.drafts : [];
    }

    public async save(userId: string, draft: Omit<JiraDraft, 'id' | 'createdAt' | 'updatedAt'>, persistence: IPersistence, read: IRead): Promise<JiraDraft> {
        const now = Date.now();
        const all = await this.list(userId, read);
        const full: JiraDraft = {
            id: newId(),
            createdAt: now,
            updatedAt: now,
            ...draft,
        };
        all.unshift(full);
        await persistence.updateByAssociation(assocForUser(userId), { drafts: all }, true);
        return full;
    }

    public async delete(userId: string, draftId: string, persistence: IPersistence, read: IRead): Promise<boolean> {
        const all = await this.list(userId, read);
        const next = all.filter((d) => d.id !== draftId);
        const changed = next.length !== all.length;
        if (!changed) {
            return false;
        }
        await persistence.updateByAssociation(assocForUser(userId), { drafts: next }, true);
        return true;
    }

    public async get(userId: string, draftId: string, read: IRead): Promise<JiraDraft | null> {
        const all = await this.list(userId, read);
        return all.find((d) => d.id === draftId) || null;
    }
}

