import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

/**
 * The secret in the address of an emailed link. It is read once and taken out
 * of the address bar, so it stays out of the history, screenshots and copied
 * addresses.
 */
export const useLinkToken = (path: string): string | undefined => {
  const params = useParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.token);

  useEffect(() => {
    if (!params.token) return;
    // Another link opened in the same tab.
    setToken(params.token);
    navigate(path, { replace: true });
  }, [navigate, params.token, path]);

  return token;
};
