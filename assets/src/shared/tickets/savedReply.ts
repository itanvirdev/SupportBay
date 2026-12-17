export interface SavedReply {
	id: number;
	title: string;
	content: string;
	category?: string | null;
	usage_count?: number;
	last_used_at?: string | null;
	last_used_by?: number | null;
}
