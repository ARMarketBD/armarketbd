import { useEffect, useState } from 'react';
import {
  SiteBranding,
  fetchSiteBranding,
  getCachedSiteBranding,
  subscribeSiteBranding,
} from '../services/brandingService';

export function useSiteBranding(): SiteBranding {
  const [branding, setBranding] = useState<SiteBranding>(() => getCachedSiteBranding());

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeSiteBranding((next) => {
      if (active) setBranding(next);
    });
    fetchSiteBranding().then((next) => {
      if (active) setBranding(next);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return branding;
}
