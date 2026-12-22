import { XMLBuilder } from 'xmlbuilder2/lib/interfaces';
import { DPID_PATTERN } from '../../../constants/ddex.constants';
import { Contributor } from '../../../entities/contributor.entity';
import {
  contributorName,
  contributorPartyKey,
  labelPartyKey,
  namedPartyKey,
  releaseLabels,
} from '../helpers/ern-artists.helper';
import { ErnParty } from '../helpers/ern-reference-manager';
import { ErnContext } from '../interfaces/ern-context.interface';

const ISNI_PATTERN = /^\d{15}[\dX]$/;
const IPI_PATTERN = /^\d{11}$/;

function contributorParty(contributor: Contributor): ErnParty {
  const isni = contributor.isni?.replace(/[\s-]/g, '').toUpperCase();
  const ipi = contributor.ipi?.replace(/\D/g, '').padStart(11, '0');
  return {
    name: contributorName(contributor),
    isni: isni && ISNI_PATTERN.test(isni) ? isni : undefined,
    ipi: contributor.ipi && ipi && IPI_PATTERN.test(ipi) ? ipi : undefined,
    ipn: contributor.ipn?.trim() || undefined,
  };
}

/** The party key of a track's rights controller, however it was entered. */
export function rightsControllerPartyKey(controller: {
  contributorId?: string;
  labelId?: string;
  controllerName: string;
}): string {
  if (controller.contributorId) return contributorPartyKey(controller.contributorId);
  if (controller.labelId) return labelPartyKey(controller.labelId);
  return namedPartyKey(controller.controllerName);
}

/**
 * Registers every party the message names, in a fixed order: labels, the
 * release's credits, then each track's credits and rights controllers in
 * track order. The other builders only look references up.
 */
export function collectParties(ctx: ErnContext): void {
  for (const label of releaseLabels(ctx)) {
    ctx.refs.registerParty(label.partyKey, {
      name: label.name,
      dpid: label.dpid && DPID_PATTERN.test(label.dpid) ? label.dpid : undefined,
    });
  }

  const bySequence = <T extends { sequenceNumber?: number | null; contributorId: string }>(
    a: T,
    b: T,
  ) =>
    (a.sequenceNumber ?? Number.MAX_SAFE_INTEGER) - (b.sequenceNumber ?? Number.MAX_SAFE_INTEGER) ||
    a.contributorId.localeCompare(b.contributorId);

  for (const credit of [...ctx.releaseContributors].sort(bySequence)) {
    if (!credit.contributor || !contributorName(credit.contributor)) continue;
    ctx.refs.registerParty(
      contributorPartyKey(credit.contributorId),
      contributorParty(credit.contributor),
    );
  }

  for (const track of ctx.tracks) {
    for (const credit of [...(ctx.trackContributorsMap.get(track.id) ?? [])].sort(bySequence)) {
      if (!credit.contributor || !contributorName(credit.contributor)) continue;
      ctx.refs.registerParty(
        contributorPartyKey(credit.contributorId),
        contributorParty(credit.contributor),
      );
    }
    for (const controller of ctx.trackRightsControllersMap.get(track.id) ?? []) {
      const key = rightsControllerPartyKey(controller);
      if (ctx.refs.hasParty(key)) continue;
      ctx.refs.registerParty(
        key,
        controller.contributor
          ? contributorParty(controller.contributor)
          : { name: (controller.label?.name || controller.controllerName).trim() },
      );
    }
  }
}

/** <PartyList>: one <Party> per registered party. Call `collectParties` first. */
export function buildPartyList(parent: XMLBuilder, ctx: ErnContext): void {
  const partyList = parent.ele('PartyList');
  for (const { ref, party } of ctx.refs.allParties()) {
    const node = partyList.ele('Party');
    node.ele('PartyReference').txt(ref);
    node.ele('PartyName').ele('FullName').txt(party.name);
    if (party.isni || party.dpid || party.ipi || party.ipn) {
      // The schema fixes this order.
      const id = node.ele('PartyId');
      if (party.isni) id.ele('ISNI').txt(party.isni);
      if (party.dpid) id.ele('DPID').txt(party.dpid);
      if (party.ipi) id.ele('IpiNameNumber').txt(party.ipi);
      if (party.ipn) id.ele('IPN').txt(party.ipn);
    }
  }
}
