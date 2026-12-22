import { XMLBuilder } from 'xmlbuilder2/lib/interfaces';
import { formatDdexDateTime } from '../helpers/ern-xml.helper';
import { ErnContext, ErnMessagingParty } from '../interfaces/ern-context.interface';

function messagingParty(parent: XMLBuilder, element: string, party: ErnMessagingParty): void {
  const node = parent.ele(element);
  node.ele('PartyId').txt(party.dpid);
  node.ele('PartyName').ele('FullName').txt(party.name);
}

/**
 * <MessageHeader>. The sender is Lens, never the artist or the label. A
 * sandbox partner gets a TestMessage, so nothing built for one can go live.
 */
export function buildMessageHeader(parent: XMLBuilder, ctx: ErnContext): void {
  const header = parent.ele('MessageHeader');
  // One thread per release and recipient: an update or a takedown continues it.
  header.ele('MessageThreadId').txt(`${ctx.release.id}:${ctx.recipient.dpid}`);
  header.ele('MessageId').txt(ctx.messageId);
  messagingParty(header, 'MessageSender', ctx.sender);
  messagingParty(header, 'MessageRecipient', ctx.recipient);
  header.ele('MessageCreatedDateTime').txt(formatDdexDateTime(ctx.createdAt));
  header.ele('MessageControlType').txt(ctx.isTest ? 'TestMessage' : 'LiveMessage');
}
