import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('LeadPilot Global Branding Standardization', () => {
  const root = process.cwd();
  const headerBar = fs.readFileSync(path.resolve(root, 'src/components/HeaderBar.tsx'), 'utf8');
  const standaloneCrm = fs.readFileSync(path.resolve(root, 'src/components/StandaloneCrm.tsx'), 'utf8');
  const adminDirectory = fs.readFileSync(path.resolve(root, 'src/components/SuperAdminClientDirectory.tsx'), 'utf8');
  const testOnboardingModal = fs.readFileSync(path.resolve(root, 'src/components/TestOnboardingModal.tsx'), 'utf8');
  const standaloneLanding = fs.readFileSync(path.resolve(root, 'src/components/StandaloneLanding.tsx'), 'utf8');
  const logoComponent = fs.readFileSync(path.resolve(root, 'src/components/LeadPilotLogo.tsx'), 'utf8');
  const indexHtml = fs.readFileSync(path.resolve(root, 'index.html'), 'utf8');
  const viteConfig = fs.readFileSync(path.resolve(root, 'vite.config.ts'), 'utf8');

  it('uses /icon.svg in LeadPilotLogo without hardcoding legacy icons', () => {
    expect(logoComponent).toContain("src = '/icon.svg'");
    expect(logoComponent).toContain("alt = 'LeadPilot'");
  });

  it('replaces legacy generator title in HeaderBar while preserving Dev Mode badge and customer business name', () => {
    expect(headerBar).not.toContain('Local Trade Master Template Generator');
    expect(headerBar).toContain('<LeadPilotLogo');
    expect(headerBar).toContain('LeadPilot');
    expect(headerBar).toContain('Dev Mode');
    expect(headerBar).toContain('currentConfig.businessName');
    expect(headerBar).toContain('Client Workspace');
  });

  it('uses LeadPilotLogo on StandaloneCrm login and CRM header while preserving activeDisplayName', () => {
    expect(standaloneCrm).toContain("import { LeadPilotLogo } from './LeadPilotLogo'");
    expect(standaloneCrm).toContain('<LeadPilotLogo size="xl"');
    expect(standaloneCrm).toContain('<LeadPilotLogo size="sm"');
    expect(standaloneCrm).toContain('{activeDisplayName}');
    expect(standaloneCrm).toContain("document.title = 'LeadPilot — CRM Sign In'");
  });

  it('uses LeadPilot branding in SuperAdminClientDirectory and TestOnboardingModal while keeping tenant Building2 icons', () => {
    expect(adminDirectory).toContain("import { LeadPilotLogo } from './LeadPilotLogo'");
    expect(adminDirectory).toContain('<LeadPilotLogo size="lg"');
    expect(adminDirectory).toContain('LeadPilot Admin Directory');
    expect(adminDirectory).toContain('<Building2');

    expect(testOnboardingModal).toContain("import { LeadPilotLogo } from './LeadPilotLogo'");
    expect(testOnboardingModal).toContain('<LeadPilotLogo size="md"');
    expect(testOnboardingModal).toContain('LeadPilot Dev Tool: Test Account Onboarding');
  });

  it('preserves customer branding on StandaloneLanding', () => {
    expect(standaloneLanding).toContain('config.businessName');
    expect(standaloneLanding).toContain('config.seo?.title || config.businessName');
    expect(standaloneLanding).not.toContain('LeadPilotLogo');
  });

  it('references all required LeadPilot branding assets in index.html, vite.config.ts, and public/', () => {
    const requiredAssets = [
      'icon.svg',
      'apple-touch-icon.png',
      'pwa-192x192.png',
      'pwa-512x512.png',
      'pwa-maskable-192x192.png',
      'pwa-maskable-512x512.png',
    ];

    for (const asset of requiredAssets) {
      expect(fs.existsSync(path.resolve(root, 'public', asset))).toBe(true);
      expect(viteConfig).toContain(asset);
    }

    expect(indexHtml).toContain('<title>LeadPilot');
    expect(indexHtml).toContain('href="/icon.svg"');
    expect(indexHtml).toContain('href="/apple-touch-icon.png"');
    expect(indexHtml).toContain('href="/pwa-192x192.png"');
    expect(viteConfig).toContain("name: 'LeadPilot'");
    expect(viteConfig).toContain("short_name: 'LeadPilot'");
  });
});
