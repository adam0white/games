import { createLab } from '@adam0white/lab-client';
import { telemetryNotice } from '@adam0white/lab-kit';

export const lab = createLab({ game: 'pass' });

let mounted = false;
/** Keep the actual SDK node outside page replacements so its central receipt stays effective. */
export function mountNotice(): void {
  if (mounted) return;
  mounted = true;
  const notice = telemetryNotice();
  if (!notice) return;
  const footer = document.createElement('footer');
  footer.id = 'recording-footer';
  notice.style.fontSize = '1rem';
  notice.style.paddingInline = '0.45rem';
  footer.append(notice);
  document.body.append(footer);
  const resize = new ResizeObserver(() => {
    document.documentElement.style.setProperty(
      '--notice-height',
      `${footer.getBoundingClientRect().height}px`,
    );
  });
  resize.observe(footer);
}
