export const Loading = ({ text = 'Loading…' }: { text?: string }) => <div className="p-4 text-muted" role="status">{text}</div>;
export const ErrorNote = ({ message }: { message: string }) => <div className="p-4 text-bad" role="alert">{message}</div>;
export const Empty = ({ text }: { text: string }) => <div className="p-4 text-muted">{text}</div>;
