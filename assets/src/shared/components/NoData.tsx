import { Empty } from "antd";

/** The one empty state used everywhere: the same icon with "No data". */
export function NoData() {
	return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No data" />;
}
