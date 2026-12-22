import Button from "@/components/inputs/Button";
import Input from "@/components/inputs/Input";
import Loader from "@/components/inputs/Loader";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import ContributorRoleMultiSelect from "@/components/contributors/ContributorRoleMultiSelect";
import { Contributor } from "@/types/models/contributor.types";
import { ContributorRole } from "@/types/models/releaseContributor.types";
import { TrackContributor } from "@/types/models/track.types";
import {
  getContributorCreditName,
  getContributorSearchName,
} from "@/utils/contributorCredit.helper";
import { FormEvent } from "react";
import { MIN_CONTRIBUTOR_SEARCH_CHARS } from "./trackForm.helpers";
import { capitalizeString } from "@/utils/strings.helper";

import { LuCheck, LuSearch, LuTrash2 } from 'react-icons/lu';
import { iconButtonDangerClassName } from '@/constants/input.constants';

import ExternalLink from '@/components/ui/ExternalLink';
import { formatPhone } from "@/utils/phone.helper";
type TrackContributorsPanelProps = {
  contributorSearchTerm: string;
  contributorSearchResults: Contributor[];
  selectedContributorId: string;
  selectedContributorRoles: ContributorRole[];
  trackContributors: TrackContributor[];
  isSearchingContributors: boolean;
  isCreatingContributor: boolean;
  isDeletingContributor: boolean;
  onContributorSearchChange: (value: string) => void;
  onSelectContributor: (contributor: Contributor) => void;
  onSelectRoles: (value: ContributorRole[]) => void;
  onAddContributor: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onDeleteContributor: (trackContributorId: string) => Promise<void>;
  onUpdateSequence?: (
    trackContributorId: string,
    sequenceNumber: number | undefined,
  ) => Promise<void>;
  isUpdatingSequence?: boolean;
};

const TrackContributorsPanel = ({
  contributorSearchTerm,
  contributorSearchResults,
  selectedContributorId,
  selectedContributorRoles,
  trackContributors,
  isSearchingContributors,
  isCreatingContributor,
  isDeletingContributor,
  onContributorSearchChange,
  onSelectContributor,
  onSelectRoles,
  onAddContributor,
  onDeleteContributor,
  onUpdateSequence,
  isUpdatingSequence,
}: TrackContributorsPanelProps) => {
  const { t } = useI18n();
  const unavailableRoles = trackContributors
    .filter(
      (contributor) => contributor.contributorId === selectedContributorId,
    )
    .map((contributor) => contributor.role);

  return (
    <SectionCard
      variant="open"
      title={t("pages.tracks.contributors.title")}
      description={
        <>
          {t("pages.tracks.contributors.description")}{" "}
          <ExternalLink href="/contributors/create?redirect=CLOSE_TAB">
            {t("pages.tracks.contributors.create")}
          </ExternalLink>
        </>
      }
    >
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => void onAddContributor(event)}
      >
        <search className="relative">
          <Input
            required
            label={t("pages.tracks.contributors.search")}
            value={contributorSearchTerm}
            onChange={(event) => onContributorSearchChange(event.target.value)}
            placeholder={t("pages.tracks.contributors.searchPlaceholder")}
            prefixIcon={LuSearch}
          />
          {contributorSearchTerm?.trim()?.length > 0 && (
            <aside className="mt-2 animate-in fade-in duration-150 rounded-md bg-(--paper) shadow-(--shadow-menu)">
              {isSearchingContributors ? (
                <span className="flex items-center gap-2 px-3 py-2 type-body text-(--muted)">
                  <Loader size="small" className="text-(--muted)" />
                  {t("pages.tracks.contributors.searching")}
                </span>
              ) : contributorSearchTerm?.trim()?.length <
                MIN_CONTRIBUTOR_SEARCH_CHARS ? (
                <p className="px-3 py-2 type-body text-(--muted)">
                  {t("pages.tracks.contributors.minChars", {
                    count: MIN_CONTRIBUTOR_SEARCH_CHARS,
                  })}
                </p>
              ) : contributorSearchResults?.length ? (
                <ul className="max-h-56 overflow-y-auto p-1">
                  {contributorSearchResults?.map((contributor) => {
                    const isSelected =
                      selectedContributorId === contributor?.id;
                    return (
                      <li key={contributor?.id}>
                        <button
                          type="button"
                          onClick={() => onSelectContributor(contributor)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-(--surface)"
                        >
                          <span className="flex min-w-0 flex-col items-start">
                            <span className="type-body text-(--ink)">
                              {getContributorSearchName(contributor)}
                            </span>
                            <span className="type-meta [overflow-wrap:anywhere]">
                              {[
                                contributor?.email,
                                formatPhone(contributor?.phoneNumber),
                                contributor?.country,
                              ]
                                .filter(Boolean)
                                .join(" · ") ||
                                t("pages.tracks.contributors.noDetails")}
                            </span>
                          </span>
                          {isSelected && (
                            <LuCheck
                              className="size-4 shrink-0 text-(--ink)"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                !(isSearchingContributors || selectedContributorId) && (
                  <p className="px-3 py-2 type-body text-(--muted)">
                    {t("pages.tracks.contributors.noResults")}
                  </p>
                )
              )}
            </aside>
          )}
        </search>

        <ContributorRoleMultiSelect
          value={selectedContributorRoles}
          unavailableRoles={unavailableRoles}
          onChange={onSelectRoles}
          disabled={isSearchingContributors || !selectedContributorId}
        />

        <Button
          submit
          type="submit"
          isLoading={isCreatingContributor}
          disabled={
            isCreatingContributor ||
            !selectedContributorId ||
            selectedContributorRoles.length === 0
          }
          className="w-fit self-end"
        >
          {t("pages.tracks.contributors.add")}
        </Button>
      </form>

      {trackContributors?.length ? (
        <ul className="mt-4 flex list-none flex-col gap-2 p-0">
          {trackContributors?.map((trackContributor) => {
            const creditName = getContributorCreditName(
              trackContributor?.contributor,
              trackContributor.role,
            );
            return (
              <li
                key={trackContributor?.id}
                className="flex items-start justify-between gap-3 rounded-md bg-(--surface) p-3"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="type-body text-(--ink)">{creditName}</p>
                  <p className="type-meta">
                    {capitalizeString(trackContributor?.role)}
                  </p>
                  {onUpdateSequence ? (
                    <label className="mt-1 flex items-center gap-2 type-meta">
                      <span className="shrink-0">
                        {t("pages.tracks.contributors.order")}
                      </span>
                      <input
                        type="number"
                        min={0}
                        className="field-chrome h-(--control-sm) min-h-(--control-sm) w-20 px-2"
                        defaultValue={trackContributor.sequenceNumber ?? ""}
                        disabled={isUpdatingSequence}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          const n = v === "" ? undefined : Number(v);
                          if (n !== undefined && Number.isNaN(n)) return;
                          void onUpdateSequence(trackContributor.id, n);
                        }}
                      />
                    </label>
                  ) : null}
                </div>
                {isDeletingContributor ? (
                  <Loader className="text-(--muted)" />
                ) : (
                  <button
                    type="button"
                    aria-label={t("pages.tracks.contributors.remove", {
                      name: creditName,
                    })}
                    className={iconButtonDangerClassName}
                    onClick={(e) => {
                      e.preventDefault();
                      void onDeleteContributor(trackContributor?.id ?? "");
                    }}
                  >
                    <LuTrash2 className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 type-body text-(--muted)">
          {t("pages.tracks.contributors.empty")}
        </p>
      )}
    </SectionCard>
  );
};

export default TrackContributorsPanel;
