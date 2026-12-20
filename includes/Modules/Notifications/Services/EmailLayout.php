<?php

declare(strict_types=1);

namespace SupportBay\Modules\Notifications\Services;

use SupportBay\Modules\Settings\Services\GeneralSettingsService;

/**
 * Wraps an HTML email body in the branded layout configured under
 * Settings > Email Notifications > Email Design. The body itself is untouched.
 */
final class EmailLayout {
  private const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

  public function __construct(private readonly GeneralSettingsService $settings) {}

  public function wrap(string $body): string {
    $design = $this->settings->emailDesign();
    $background = esc_attr($design['background_color']);
    $radius = (int) $design['border_radius'];
    $site = get_bloginfo('name');

    $rows = '';
    if ($design['logo_url'] !== '') {
      $rows .= '<tr><td align="center" style="padding:24px 32px 16px;"><img src="' . esc_url($design['logo_url']) . '" alt="' . esc_attr($site) . '" style="display:inline-block;max-width:240px;max-height:56px;height:auto;border:0;"></td></tr>';
    }
    $title = $design['header_title'] !== '' || $design['logo_url'] !== '' ? $design['header_title'] : $site;
    if ($title !== '') {
      $rows .= '<tr><td align="' . ($design['logo_url'] !== '' ? 'left' : 'center') . '" style="padding:' . ($design['logo_url'] !== '' ? '8px 32px 16px' : '24px 32px') . ';font:700 24px/1.3 ' . self::FONT . ';color:#111111;">' . esc_html($title) . '</td></tr>';
    }

    $footer = $design['footer_text'] !== ''
      ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;"><tr><td align="center" style="padding:20px 16px 0;font:12px/1.6 ' . self::FONT . ';color:' . esc_attr($design['footer_color']) . ';">'
        . nl2br(esc_html($design['footer_text']))
        . '</td></tr></table>'
      : '';

    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
      . '<body style="margin:0;padding:0;background:' . $background . ';">'
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' . $background . ';"><tr><td align="center" style="padding:32px 16px;">'
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:' . $radius . 'px;border-collapse:separate;overflow:hidden;">'
      . '<tr><td style="border-bottom:1px solid #eeeeee;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' . $rows . '</table></td></tr>'
      . '<tr><td style="padding:28px 32px;font:15px/1.7 ' . self::FONT . ';color:#444444;">' . $body . '</td></tr>'
      . '</table>' . $footer
      . '</td></tr></table></body></html>';
  }
}
