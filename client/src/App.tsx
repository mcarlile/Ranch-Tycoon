import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { theme } from "./theme";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import RanchDetail from "@/pages/RanchDetail";
import TycoonMode from "@/pages/TycoonMode";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/ranch/:id/tycoon" component={TycoonMode} />
      <Route path="/ranch/:id" component={RanchDetail} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Toaster />
        <Router />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
