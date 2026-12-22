export const getProductionYearOptions = (length: number = 100): { label: string; value: string }[] => {
  const currentYear = new Date().getFullYear();
  return Array.from({ length }, (_, i) => currentYear - i).map((year) => ({
    label: year.toString(),
    value: year.toString(),
  }));
};
/** The release type a track count implies: 1 to 3 single, 4 to 6 EP, 7 or more album. */
export const releaseTypeForTrackCount = (count: number): 'SINGLE' | 'EP' | 'ALBUM' =>
  count >= 7 ? 'ALBUM' : count >= 4 ? 'EP' : 'SINGLE';
