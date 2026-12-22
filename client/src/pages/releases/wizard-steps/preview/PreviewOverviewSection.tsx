import { motion } from "framer-motion";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import DashboardSection from "@/pages/dashboard/components/DashboardSection";
import { ContributorRole, ReleaseContributor } from "@/types/models/releaseContributor.types";
import { Release } from "@/types/models/release.types";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { ReleaseGenreType } from "@/types/models/releaseGenre.types";

interface PreviewOverviewSectionProps {
  release: Release;
  contributors?: ReleaseContributor[];
}

const getContributorName = (contributor?: ReleaseContributor["contributor"]) =>
  contributor?.displayName || contributor?.name || contributor?.email || "";

const PreviewOverviewSection = ({
  release,
  contributors = [],
}: PreviewOverviewSectionProps) => {
  const primaryArtists = contributors
    .filter((contributor) => contributor.role === ContributorRole.PRIMARY_ARTIST)
    .map((contributor) => getContributorName(contributor.contributor))
    .filter(Boolean);

  const featuredArtists = contributors
    .filter((contributor) => contributor.role === ContributorRole.FEATURED_ARTIST)
    .map((contributor) => getContributorName(contributor.contributor))
    .filter(Boolean);

  const displayArtist =
    primaryArtists.length > 0
      ? `${primaryArtists.join(", ")}${featuredArtists.length > 0 ? ` feat. ${featuredArtists.join(", ")}` : ""}`
      : "—";

  const primaryGenre =
    release.genres?.find((item) => item.type === ReleaseGenreType.PRIMARY)?.genre
      ?.name || "—";
  const secondaryGenre =
    release.genres?.find((item) => item.type === ReleaseGenreType.SECONDARY)?.genre
      ?.name || "—";

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <DashboardSection title="Release Overview" label="Metadata">
        <section className="flex flex-col gap-5 sm:flex-row">
          {release.coverArtUrl ? (
            <figure className="shrink-0">
              <img
                src={release.coverArtUrl}
                alt={`${release.title} cover art`}
                className="h-40 w-40 rounded-(--radius-card) object-cover"
              />
              <figcaption className="mt-2 max-w-[160px] truncate text-xs text-(--muted)">
                {release.title}
              </figcaption>
            </figure>
          ) : (
            <figure className="flex h-40 w-40 shrink-0 items-center justify-center rounded-(--radius-card) bg-(--surface)">
              <figcaption className="text-xs text-(--muted)">
                No cover art
              </figcaption>
            </figure>
          )}

          <KeyValueList className="w-full md:grid-cols-2 lg:grid-cols-3">
            <KeyValuePair keyText="Title" label="Title" valueText={release.title || ""} />
            <KeyValuePair keyText="Display Artist" label="Display Artist" valueText={displayArtist} />
            <KeyValuePair keyText="Title Version" label="Title Version" valueText={release.titleVersion || "—"} />
            <KeyValuePair keyText="Type" label="Type" valueText={capitalizeString(release.type) || "—"} />
            <KeyValuePair keyText="Language" label="Language" valueText={release.primaryLanguage?.toUpperCase() || "—"} />
            <KeyValuePair keyText="Parental Advisory" label="Parental Advisory" valueText={capitalizeString(release.parentalAdvisory) || "—"} />
            <KeyValuePair keyText="Production Year" label="Production Year" valueText={release.productionYear || "—"} />
            <KeyValuePair keyText="Original Release Date" label="Original Release Date" valueText={formatDate(release.originalReleaseDate) || "—"} />
            <KeyValuePair keyText="Digital Release Date" label="Digital Release Date" valueText={formatDate(release.digitalReleaseDate) || "—"} />
            <KeyValuePair keyText="Preorder Date" label="Preorder Date" valueText={formatDate(release.preorderDate) || "—"} />
            <KeyValuePair keyText="Catalog Number" label="Catalog Number" valueText={release.catalogNumber || "—"} />
            <KeyValuePair keyText="UPC" label="UPC" valueText={release.upc || "—"} />
            <KeyValuePair keyText="Primary Genre" label="Primary Genre" valueText={primaryGenre} />
            <KeyValuePair keyText="Secondary Genre" label="Secondary Genre" valueText={secondaryGenre} />
            <KeyValuePair keyText="Metadata Language" label="Metadata Language" valueText={release.metadataLanguage?.toUpperCase() || "—"} />
            <KeyValuePair keyText="GRid" label="GRid" valueText={release.grid || "—"} />
            <KeyValuePair keyText="Keywords" label="Keywords" valueText={release.keywords?.join(", ") || "—"} />
            <KeyValuePair keyText="Marketing Comment" label="Marketing Comment" valueText={release.marketingComment || "—"} />
            <KeyValuePair keyText="Description" label="Description" valueText={release.description || "—"} />
          </KeyValueList>
        </section>

        <KeyValueList className="mt-3 md:grid-cols-2 lg:grid-cols-4">
          <KeyValuePair keyText="© line year" label="© line year" valueText={release.cLine?.year || "—"} />
          <KeyValuePair keyText="© line owner" label="© line owner" valueText={release.cLine?.owner || "—"} />
          <KeyValuePair keyText="℗ line year" label="℗ line year" valueText={release.pLine?.year || "—"} />
          <KeyValuePair keyText="℗ line owner" label="℗ line owner" valueText={release.pLine?.owner || "—"} />
        </KeyValueList>
      </DashboardSection>
    </motion.article>
  );
};

export default PreviewOverviewSection;
