/**
 * CompanyThemeContext
 *
 * Fetches GET_COMPANY_PROFILE once on login and generates a full 50-700
 * colour palette from the company's primaryColor + secondaryColor, exactly
 * as the web frontend does via CSS custom properties.
 *
 * Usage:
 *   const { primary, secondary, profile } = useCompanyTheme();
 *   // primary[600] === company's main brand colour, darkened by 8%
 */
import { createContext, useContext, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useAuth } from './AuthContext';
import { GET_COMPANY_PROFILE } from '../graphql/queries';
import { generatePalette } from '../utils/colorUtils';
import { palette as staticPalette } from '../theme';

const CompanyThemeContext = createContext({
  primary:   staticPalette.primary,   // fallback: static emerald
  secondary: staticPalette.slate,     // fallback: static slate
  profile:   null,
});

export function CompanyThemeProvider({ children }) {
  const { isAuthenticated } = useAuth();

  const { data } = useQuery(GET_COMPANY_PROFILE, {
    skip: !isAuthenticated,
    fetchPolicy: 'cache-and-network',
  });

  const profile = data?.getCompanyProfile ?? null;

  const primary = useMemo(
    () => generatePalette(profile?.primaryColor,   '#10b981'),
    [profile?.primaryColor],
  );

  const secondary = useMemo(
    () => generatePalette(profile?.secondaryColor, '#1f2937'),
    [profile?.secondaryColor],
  );

  return (
    <CompanyThemeContext.Provider value={{ primary, secondary, profile }}>
      {children}
    </CompanyThemeContext.Provider>
  );
}

export const useCompanyTheme = () => useContext(CompanyThemeContext);
