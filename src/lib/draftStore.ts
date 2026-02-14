import { IPersistence, IPersistenceRead } from '@rocket.chat/apps-engine/definition/accessors';
import { RocketChatAssociationModel, RocketChatAssociationRecord } from '@rocket.chat/apps-engine/definition/metadata';
import { DRAFT_ASSOC_KEY } from '../constants';
import { JiraDraft } from '../types';

const associationsFor = (userId: string): Array<RocketChatAssociationRecord> => ([
    new RocketChatAssociationRecord(RocketChatAssociationModel.USER, userId),
    new RocketChatAssociationRecord(RocketChatAssociationModel.MISC, DRAFT_ASSOC_KEY),
]);

export const saveDraft = async (persistence: IPersistence, userId: string, draft: JiraDraft): Promise<void> => {
    await persistence.updateByAssociations(associationsFor(userId), draft, true);
};

export const getDraft = async (persistenceRead: IPersistenceRead, userId: string): Promise<JiraDraft | undefined> => {
    const records = await persistenceRead.readByAssociations(associationsFor(userId));
    if (!records || records.length === 0) {
        return undefined;
    }

    return records[0] as JiraDraft;
};

export const clearDraft = async (persistence: IPersistence, userId: string): Promise<void> => {
    await persistence.removeByAssociations(associationsFor(userId));
};
