export const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value.trim());
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.');
  } catch {
    return false;
  }
};

/** Adds the beginning to an address typed without it: `instagram.com/name`, `www.name.com`. */
export const completeWebAddress = (value: string): string =>
  /^(www\.([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?|([a-z0-9-]+\.)+[a-z]{2,}\/\S*)$/i.test(value.trim())
    ? `https://${value.trim()}`
    : value.trim();

/** What a profile field takes: a web address, or the artist's id or handle there. The API has the same rule. */
export const isProfileLink = (value: string): boolean =>
  isHttpUrl(value) || /^(spotify:artist:)?@?[\w.-]{1,100}$/.test(value.trim());
