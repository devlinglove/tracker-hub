import { Box, Typography } from '@mui/material';
import { previewLines } from './authTypes';

/** Shows what the backend will send to the vendor, built from the provider's config. Secrets masked. */
export default function RequestPreview({ provider, credentials, baseUrl }) {
  if (!provider) return null;
  const base = (baseUrl || provider.baseUrl || 'https://vendor.example').replace(/\/+$/, '');
  const lines = previewLines(provider, credentials).map((l) => l.replaceAll('{baseUrl}', base));

  return (
    <Box sx={{ border: '1px dashed', borderColor: 'divider', borderRadius: 1, p: 1.5, bgcolor: 'action.hover' }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 600 }}>
        Request preview (secrets masked)
      </Typography>
      <Box
        component="pre"
        aria-live="polite"
        sx={{
          m: 0,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontSize: '0.75rem',
          lineHeight: 1.7,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
        }}
      >
        {lines.map((l, i) => (
          <Box
            key={i}
            component="span"
            sx={{
              display: 'block',
              minHeight: '1.7em',
              color: /^(GET |POST |PUT |PATCH |→)/.test(l) ? 'text.secondary' : 'primary.main',
            }}
          >
            {l}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
