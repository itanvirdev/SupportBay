<?php

declare(strict_types=1);

namespace SupportBay\Common\Utilities;

final class CsvExporter {
  /**
   * @param array<int, array{name: string, headers: string[], rows: array<int, array<int, float|int|string>>}> $sections
   */
  public function generate(array $sections): string {
    $lines = ["\xEF\xBB\xBF" . $this->line([$sections[0]['name'] ?? ''])];
    $first = true;

    foreach ($sections as $section) {
      if (! $first) {
        $lines[] = '';
        $lines[] = $this->line([$section['name']]);
      }
      $first = false;
      $lines[] = $this->line($section['headers']);
      foreach ($section['rows'] as $row) {
        $lines[] = $this->line($row);
      }
    }

    return implode("\n", $lines) . "\n";
  }

  /** @param array<int, float|int|string> $values */
  private function line(array $values): string {
    return implode(',', array_map(function ($value): string {
      $value = $this->safe($value);

      return preg_match('/[",\r\n]/', $value) === 1
        ? '"' . str_replace('"', '""', $value) . '"'
        : $value;
    }, $values));
  }

  private function safe(float|int|string $value): string {
    $value = (string) $value;

    return preg_match('/^[=+\-@\t\r]/', $value) === 1
      ? "'" . $value
      : $value;
  }
}
