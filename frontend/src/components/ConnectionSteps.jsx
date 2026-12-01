import { Box, Typography } from '@mui/material';
import CheckCircle from '@mui/icons-material/CheckCircle';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import RemoveCircleOutline from '@mui/icons-material/RemoveCircleOutline';

const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: '0.75rem' };

function Step({ title, step, skippedText, children }) {
  const state = !step ? 'skipped' : step.ok ? 'ok' : 'failed';
  const Icon = state === 'ok' ? CheckCircle : state === 'failed' ? ErrorOutline : RemoveCircleOutline;
  const color = state === 'ok' ? 'success.main' : state === 'failed' ? 'error.main' : 'text.disabled';

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 1, rowGap: 0.5 }}>
      <Icon fontSize="small" sx={{ color, mt: '1px' }} />
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {title}
          {step?.latencyMs != null && (
            <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
              {step.latencyMs} ms
            </Typography>
          )}
        </Typography>
        <Typography variant="caption" color={state === 'failed' ? 'error.main' : 'text.secondary'} sx={{ display: 'block', overflowWrap: 'anywhere' }}>
          {step ? step.message : skippedText}
        </Typography>
        {children}
      </Box>
    </Box>
  );
}

/** Authentication result of POST /integrations/test-connection. */
export default function ConnectionSteps({ result }) {
  if (!result || result.state === 'testing') return null;
  const auth = result;
  const unverified = auth.ok && auth.verified === false && auth.mode === 'per-request';

  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5, display: 'grid', gap: 1.25 }}>
      <Step title="Authentication" step={unverified ? null : auth} skippedText={auth.message}>
        {auth?.request && (
          <Typography variant="caption" color="text.secondary" sx={{ ...mono, display: 'block' }}>
            {auth.request.method} {auth.request.url}
          </Typography>
        )}
        {auth?.ok && auth.mode === 'login' && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            Token type: {auth.tokenType || 'raw (no prefix)'}
            {auth.expiresInSeconds != null && ` · expires in ${auth.expiresInSeconds} s`}
            {` · refresh token: ${auth.refreshToken ? 'yes' : 'no'}`}
          </Typography>
        )}
        {auth?.responseFields?.length > 0 && (
          <Box component="details" sx={{ mt: 0.5 }}>
            <Typography component="summary" variant="caption" sx={{ cursor: 'pointer', fontWeight: 600 }}>
              Login response ({auth.responseFields.length} fields)
            </Typography>
            <Box component="table" sx={{ ...mono, mt: 0.5, borderCollapse: 'collapse', '& td': { pr: 2, py: 0.25, verticalAlign: 'top', overflowWrap: 'anywhere' } }}>
              <tbody>
                {auth.responseFields.map((f) => (
                  <tr key={f.path}>
                    <td>{f.path}</td>
                    <Box component="td" sx={{ color: 'text.secondary' }}>{f.type}</Box>
                    <td>{f.value ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        )}
      </Step>

    </Box>
  );
}
