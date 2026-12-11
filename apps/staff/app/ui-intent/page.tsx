'use client';

import { AppShell } from '../components/app-shell';
import * as C_area_chart from '@stayhub/ui/intentui/area-chart';
import * as C_avatar from '@stayhub/ui/intentui/avatar';
import * as C_badge from '@stayhub/ui/intentui/badge';
import * as C_bar_chart from '@stayhub/ui/intentui/bar-chart';
import * as C_breadcrumbs from '@stayhub/ui/intentui/breadcrumbs';
import * as C_button from '@stayhub/ui/intentui/button';
import * as C_button_group from '@stayhub/ui/intentui/button-group';
import * as C_calendar from '@stayhub/ui/intentui/calendar';
import * as C_calendar2 from '@stayhub/ui/intentui/calendar2';
import * as C_card from '@stayhub/ui/intentui/card';
import * as C_carousel from '@stayhub/ui/intentui/carousel';
import * as C_chart from '@stayhub/ui/intentui/chart';
import * as C_checkbox from '@stayhub/ui/intentui/checkbox';
import * as C_choice_box from '@stayhub/ui/intentui/choice-box';
import * as C_color_area from '@stayhub/ui/intentui/color-area';
import * as C_color_field from '@stayhub/ui/intentui/color-field';
import * as C_color_picker from '@stayhub/ui/intentui/color-picker';
import * as C_color_slider from '@stayhub/ui/intentui/color-slider';
import * as C_color_swatch from '@stayhub/ui/intentui/color-swatch';
import * as C_color_swatch_picker from '@stayhub/ui/intentui/color-swatch-picker';
import * as C_color_thumb from '@stayhub/ui/intentui/color-thumb';
import * as C_color_wheel from '@stayhub/ui/intentui/color-wheel';
import * as C_combo_box from '@stayhub/ui/intentui/combo-box';
import * as C_command_menu from '@stayhub/ui/intentui/command-menu';
import * as C_container from '@stayhub/ui/intentui/container';
import * as C_date_field from '@stayhub/ui/intentui/date-field';
import * as C_date_picker from '@stayhub/ui/intentui/date-picker';
import * as C_date_range_picker from '@stayhub/ui/intentui/date-range-picker';
import * as C_description_list from '@stayhub/ui/intentui/description-list';
import * as C_dialog from '@stayhub/ui/intentui/dialog';
import * as C_disclosure_group from '@stayhub/ui/intentui/disclosure-group';
import * as C_drop_zone from '@stayhub/ui/intentui/drop-zone';
import * as C_dropdown from '@stayhub/ui/intentui/dropdown';
import * as C_field from '@stayhub/ui/intentui/field';
import * as C_file_trigger from '@stayhub/ui/intentui/file-trigger';
import * as C_grid_list from '@stayhub/ui/intentui/grid-list';
import * as C_heading from '@stayhub/ui/intentui/heading';
import * as C_input from '@stayhub/ui/intentui/input';
import * as C_input_otp from '@stayhub/ui/intentui/input-otp';
import * as C_keyboard from '@stayhub/ui/intentui/keyboard';
import * as C_leaderboard from '@stayhub/ui/intentui/leaderboard';
import * as C_line_chart from '@stayhub/ui/intentui/line-chart';
import * as C_link from '@stayhub/ui/intentui/link';
import * as C_list_box from '@stayhub/ui/intentui/list-box';
import * as C_loader from '@stayhub/ui/intentui/loader';
import * as C_menu from '@stayhub/ui/intentui/menu';
import * as C_meter from '@stayhub/ui/intentui/meter';
import * as C_multiple_select from '@stayhub/ui/intentui/multiple-select';
import * as C_native_select from '@stayhub/ui/intentui/native-select';
import * as C_navbar from '@stayhub/ui/intentui/navbar';
import * as C_note from '@stayhub/ui/intentui/note';
import * as C_number_field from '@stayhub/ui/intentui/number-field';
import * as C_pagination from '@stayhub/ui/intentui/pagination';
import * as C_pie_chart from '@stayhub/ui/intentui/pie-chart';
import * as C_popover from '@stayhub/ui/intentui/popover';
import * as C_preview from '@stayhub/ui/intentui/preview';
import * as C_progress_bar from '@stayhub/ui/intentui/progress-bar';
import * as C_progress_circle from '@stayhub/ui/intentui/progress-circle';
import * as C_progress_list from '@stayhub/ui/intentui/progress-list';
import * as C_radar_chart from '@stayhub/ui/intentui/radar-chart';
import * as C_radial_bar_chart from '@stayhub/ui/intentui/radial-bar-chart';
import * as C_radio from '@stayhub/ui/intentui/radio';
import * as C_range_calendar from '@stayhub/ui/intentui/range-calendar';
import * as C_scroll_area from '@stayhub/ui/intentui/scroll-area';
import * as C_search_field from '@stayhub/ui/intentui/search-field';
import * as C_select from '@stayhub/ui/intentui/select';
import * as C_separator from '@stayhub/ui/intentui/separator';
import * as C_sheet from '@stayhub/ui/intentui/sheet';
import * as C_show_more from '@stayhub/ui/intentui/show-more';
import * as C_sidebar from '@stayhub/ui/intentui/sidebar';
import * as C_skeleton from '@stayhub/ui/intentui/skeleton';
import * as C_slider from '@stayhub/ui/intentui/slider';
import * as C_snippet from '@stayhub/ui/intentui/snippet';
import * as C_switch from '@stayhub/ui/intentui/switch';
import * as C_table from '@stayhub/ui/intentui/table';
import * as C_tabs from '@stayhub/ui/intentui/tabs';
import * as C_tag_field from '@stayhub/ui/intentui/tag-field';
import * as C_tag_group from '@stayhub/ui/intentui/tag-group';
import * as C_text from '@stayhub/ui/intentui/text';
import * as C_text_field from '@stayhub/ui/intentui/text-field';
import * as C_textarea from '@stayhub/ui/intentui/textarea';
import * as C_time_field from '@stayhub/ui/intentui/time-field';
import * as C_toast from '@stayhub/ui/intentui/toast';
import * as C_toggle from '@stayhub/ui/intentui/toggle';
import * as C_toggle_group from '@stayhub/ui/intentui/toggle-group';
import * as C_toolbar from '@stayhub/ui/intentui/toolbar';
import * as C_tooltip from '@stayhub/ui/intentui/tooltip';
import * as C_tracker from '@stayhub/ui/intentui/tracker';
import * as C_tree from '@stayhub/ui/intentui/tree';

const modules = [
  { name: 'area-chart', mod: C_area_chart },
  { name: 'avatar', mod: C_avatar },
  { name: 'badge', mod: C_badge },
  { name: 'bar-chart', mod: C_bar_chart },
  { name: 'breadcrumbs', mod: C_breadcrumbs },
  { name: 'button', mod: C_button },
  { name: 'button-group', mod: C_button_group },
  { name: 'calendar', mod: C_calendar },
  { name: 'calendar2', mod: C_calendar2 },
  { name: 'card', mod: C_card },
  { name: 'carousel', mod: C_carousel },
  { name: 'chart', mod: C_chart },
  { name: 'checkbox', mod: C_checkbox },
  { name: 'choice-box', mod: C_choice_box },
  { name: 'color-area', mod: C_color_area },
  { name: 'color-field', mod: C_color_field },
  { name: 'color-picker', mod: C_color_picker },
  { name: 'color-slider', mod: C_color_slider },
  { name: 'color-swatch', mod: C_color_swatch },
  { name: 'color-swatch-picker', mod: C_color_swatch_picker },
  { name: 'color-thumb', mod: C_color_thumb },
  { name: 'color-wheel', mod: C_color_wheel },
  { name: 'combo-box', mod: C_combo_box },
  { name: 'command-menu', mod: C_command_menu },
  { name: 'container', mod: C_container },
  { name: 'date-field', mod: C_date_field },
  { name: 'date-picker', mod: C_date_picker },
  { name: 'date-range-picker', mod: C_date_range_picker },
  { name: 'description-list', mod: C_description_list },
  { name: 'dialog', mod: C_dialog },
  { name: 'disclosure-group', mod: C_disclosure_group },
  { name: 'drop-zone', mod: C_drop_zone },
  { name: 'dropdown', mod: C_dropdown },
  { name: 'field', mod: C_field },
  { name: 'file-trigger', mod: C_file_trigger },
  { name: 'grid-list', mod: C_grid_list },
  { name: 'heading', mod: C_heading },
  { name: 'input', mod: C_input },
  { name: 'input-otp', mod: C_input_otp },
  { name: 'keyboard', mod: C_keyboard },
  { name: 'leaderboard', mod: C_leaderboard },
  { name: 'line-chart', mod: C_line_chart },
  { name: 'link', mod: C_link },
  { name: 'list-box', mod: C_list_box },
  { name: 'loader', mod: C_loader },
  { name: 'menu', mod: C_menu },
  { name: 'meter', mod: C_meter },
  { name: 'multiple-select', mod: C_multiple_select },
  { name: 'native-select', mod: C_native_select },
  { name: 'navbar', mod: C_navbar },
  { name: 'note', mod: C_note },
  { name: 'number-field', mod: C_number_field },
  { name: 'pagination', mod: C_pagination },
  { name: 'pie-chart', mod: C_pie_chart },
  { name: 'popover', mod: C_popover },
  { name: 'preview', mod: C_preview },
  { name: 'progress-bar', mod: C_progress_bar },
  { name: 'progress-circle', mod: C_progress_circle },
  { name: 'progress-list', mod: C_progress_list },
  { name: 'radar-chart', mod: C_radar_chart },
  { name: 'radial-bar-chart', mod: C_radial_bar_chart },
  { name: 'radio', mod: C_radio },
  { name: 'range-calendar', mod: C_range_calendar },
  { name: 'scroll-area', mod: C_scroll_area },
  { name: 'search-field', mod: C_search_field },
  { name: 'select', mod: C_select },
  { name: 'separator', mod: C_separator },
  { name: 'sheet', mod: C_sheet },
  { name: 'show-more', mod: C_show_more },
  { name: 'sidebar', mod: C_sidebar },
  { name: 'skeleton', mod: C_skeleton },
  { name: 'slider', mod: C_slider },
  { name: 'snippet', mod: C_snippet },
  { name: 'switch', mod: C_switch },
  { name: 'table', mod: C_table },
  { name: 'tabs', mod: C_tabs },
  { name: 'tag-field', mod: C_tag_field },
  { name: 'tag-group', mod: C_tag_group },
  { name: 'text', mod: C_text },
  { name: 'text-field', mod: C_text_field },
  { name: 'textarea', mod: C_textarea },
  { name: 'time-field', mod: C_time_field },
  { name: 'toast', mod: C_toast },
  { name: 'toggle', mod: C_toggle },
  { name: 'toggle-group', mod: C_toggle_group },
  { name: 'toolbar', mod: C_toolbar },
  { name: 'tooltip', mod: C_tooltip },
  { name: 'tracker', mod: C_tracker },
  { name: 'tree', mod: C_tree },
];

export default function IntentUIShowcasePage() {
  return (
    <AppShell>
      <main className="page">
        <p className="eyebrow">Design system</p>
        <h1 className="sh-h1">Intent UI components</h1>
        <p className="sh-text-muted" style={{ marginBottom: 24 }}>
          All installed Intent UI component modules are loaded by this page.
        </p>
        <div className="cards">
          {modules.map((m) => (
            <section key={m.name} className="card">
              <h2>{m.name}</h2>
              <p className="sh-text-muted">Exports: {Object.keys(m.mod).join(', ') || '(none)'}</p>
            </section>
          ))}
        </div>
      </main>
    </AppShell>
  );
}
