import { API_URL } from '@/constants/environments.constants';
import { authorizedFetch } from '@/state/api/authorizedFetch';

/**
 * Saves a file the API only gives to a signed-in user. A plain link cannot
 * carry the session, so the file is fetched and handed to the browser.
 */
export const downloadFile = async (path: string, fileName: string) => {
  const response = await authorizedFetch(`${API_URL}${path}`);
  if (!response.ok) {
    throw { data: await response.json().catch(() => null) };
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
