import { useState } from 'react';
import { Box, Drawer, Paper, Typography } from '@mui/material';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

const NAV_WIDTH = 240;

export default function AppShell() {
  const [navOpen, setNavOpen] = useState(false);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <Box sx={{ width: NAV_WIDTH, flexShrink: 0, display: { xs: 'none', md: 'block' } }}>
        <Box sx={{ position: 'sticky', top: 0 }}>
          <Sidebar />
        </Box>
      </Box>
      <Drawer
        open={navOpen}
        onClose={() => setNavOpen(false)}
        sx={{ display: { md: 'none' } }}
        PaperProps={{ sx: { width: 260, bgcolor: 'background.default' } }}
      >
        <Sidebar onNavigate={() => setNavOpen(false)} />
      </Drawer>

      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Topbar onOpenNav={() => setNavOpen(true)} />
        <Box component="main" sx={{ flex: 1, px: { xs: 1.5, md: 2.5 }, pr: { md: 2.5 } }}>
          <Paper sx={{ p: { xs: 2, md: 1.5 }, pt: { md: 1 }, minHeight: 'calc(100vh - 140px)', borderRadius: 2 }}>
            <Outlet />
          </Paper>
        </Box>
        <Typography component="footer" variant="body2" color="text.secondary" sx={{ px: { xs: 1.5, md: 2.5 }, py: 2.5 }}>
          © {new Date().getFullYear()} TrackerHub. All Rights Reserved.
        </Typography>
      </Box>
    </Box>
  );
}
