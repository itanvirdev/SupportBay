import { Checkbox, Form, Input, Select } from "antd";

export interface TicketCustomFieldOption {
	id: number;
	name: string;
	type: "text" | "textarea" | "email" | "url" | "number" | "select" | "checkbox";
	placeholder: string | null;
	options: string[];
	is_required: boolean;
	category_ids: number[];
}

interface Props {
	fields: TicketCustomFieldOption[];
	categoryId: number | null;
	values: Record<number, string>;
	change: (id: number, value: string) => void;
}

/** Custom fields that apply to the selected category, rendered with Ant Design inputs. */
export function CustomFieldInputs({ fields, categoryId, values, change }: Props) {
	const applicable = fields.filter(field => field.category_ids.length === 0 || (categoryId !== null && field.category_ids.includes(categoryId)));

	return (
		<>
			{applicable.map(field => {
				const value = values[field.id] ?? "";
				if (field.type === "checkbox") {
					return (
						<Form.Item key={field.id}>
							<Checkbox checked={value === "1"} onChange={event => change(field.id, event.target.checked ? "1" : "0")}>
								{field.name}
							</Checkbox>
						</Form.Item>
					);
				}
				return (
					<Form.Item key={field.id} label={field.name} required={field.is_required}>
						{field.type === "textarea" ? (
							<Input.TextArea rows={3} value={value} placeholder={field.placeholder ?? undefined} onChange={event => change(field.id, event.target.value)} />
						) : field.type === "select" ? (
							<Select
								value={value || undefined}
								placeholder={field.placeholder || "Select an option…"}
								onChange={(next: string) => change(field.id, next)}
								options={field.options.map(option => ({ value: option, label: option }))}
							/>
						) : (
							<Input type={field.type} value={value} placeholder={field.placeholder ?? undefined} onChange={event => change(field.id, event.target.value)} />
						)}
					</Form.Item>
				);
			})}
		</>
	);
}
