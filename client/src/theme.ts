import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#2d5f2e', // dark green
    },
    secondary: {
      main: '#6a4b3a', // brown
    },
    background: {
      default: '#2b5a2b', // grass green background
      paper: '#c3c7cb', // windows 95/RCT2 dialog gray
    },
    text: {
      primary: '#000000',
      secondary: '#404040',
    },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    h1: {
      fontFamily: '"VT323", monospace',
      color: '#fff',
      textShadow: '2px 2px 0px #000',
    },
    h2: {
      fontFamily: '"VT323", monospace',
      textShadow: '1px 1px 0px #000',
      color: '#fff',
    },
    h3: {
      fontFamily: '"VT323", monospace',
    },
    h4: {
      fontFamily: '"VT323", monospace',
    },
    h5: {
      fontFamily: '"VT323", monospace',
    },
    h6: {
      fontFamily: '"VT323", monospace',
    },
    button: {
      fontFamily: '"VT323", monospace',
      fontSize: '1.2rem',
    }
  },
  shape: {
    borderRadius: 0,
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'20\' height=\'20\' viewBox=\'0 0 20 20\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M0 0h20v20H0V0zm10 10h10v10H10V10zM0 10h10v10H0V10zM10 0h10v10H10V0z\' fill=\'%23254e25\' fill-opacity=\'0.4\' fill-rule=\'evenodd\'/%3E%3C/svg%3E")',
          backgroundColor: '#2b5a2b',
        }
      }
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          border: '2px solid',
          borderTopColor: '#dfdfdf',
          borderLeftColor: '#dfdfdf',
          borderRightColor: '#404040',
          borderBottomColor: '#404040',
          boxShadow: 'inset 1px 1px 0px #fff, inset -1px -1px 0px #808080',
          backgroundColor: '#c3c7cb',
        }
      }
    },
    MuiButton: {
      styleOverrides: {
        root: {
          backgroundColor: '#c3c7cb',
          color: '#000',
          border: '2px solid',
          borderTopColor: '#dfdfdf',
          borderLeftColor: '#dfdfdf',
          borderRightColor: '#404040',
          borderBottomColor: '#404040',
          boxShadow: 'inset 1px 1px 0px #fff, inset -1px -1px 0px #808080',
          '&:hover': {
            backgroundColor: '#dfdfdf',
          },
          '&:active': {
            borderTopColor: '#404040',
            borderLeftColor: '#404040',
            borderRightColor: '#dfdfdf',
            borderBottomColor: '#dfdfdf',
            boxShadow: 'inset 1px 1px 0px #808080, inset -1px -1px 0px #fff',
          }
        },
        containedPrimary: {
          backgroundColor: '#2d5f2e',
          color: '#fff',
          '&:hover': {
            backgroundColor: '#3d7f3e',
          }
        }
      }
    },
    MuiCard: {
      styleOverrides: {
        root: {
          marginBottom: '16px',
        }
      }
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          backgroundColor: '#2d5f2e',
          color: '#fff',
          padding: '8px 16px',
          fontFamily: '"VT323", monospace',
          textShadow: '1px 1px 0px #000',
          borderBottom: '2px solid #404040',
        }
      }
    }
  }
});
