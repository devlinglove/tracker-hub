import { Box, Typography } from '@mui/material';
import { getAuthType } from './authTypes';

/** Shows what the vendor will receive, with secrets masked. */
export default function RequestPreview({ auth, baseUrl }) {
  const def = getAuthType(auth?.type);
  const base = (baseUrl || 'https://vendor.example').replace(/\/$/, '');
  const lines = def ? def.preview(auth).map((l) => l.replaceAll('{baseUrl}', base)) : [];
  if (!lines.length) return null;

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
              color: /^(GET |\(|→)/.test(l) ? 'text.secondary' : 'primary.main',
            }}
          >
            {l}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
