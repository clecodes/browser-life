defmodule CoordinatorWeb.RawUploadBypass do
  @moduledoc """
  Keeps the endpoint's `Plug.Parsers` away from the two raw island uploads,
  `PUT /api/segments/:id/checkpoint` and `PUT /api/segments/:id/files/:name`.

  Their bodies are opaque bytes the controller streams to disk only after it has
  checked the segment's run lease. Without this, a JSON body would be read and
  decoded (up to the parser's limit) and a multipart body would be staged to
  temporary files before the lease check could answer 409. Setting `body_params`
  to an empty map makes `Plug.Parsers` skip the body and merge only the query
  string, which is where `island` and `lease` are carried.

  Any 4xx or 5xx answer on these routes also closes an HTTP/1.x connection, so
  the server never drains a refused body.

  Routes are recognised on URI-decoded path segments, as `Phoenix.Router` does.
  """
  @behaviour Plug

  @impl true
  def init(opts), do: opts

  @impl true
  # POST too: `Plug.MethodOverride` runs after the parser and could turn a
  # parsed POST into one of these PUTs. Unparsed, a POST here stays a POST and
  # finds no route.
  def call(%Plug.Conn{method: method, path_info: path_info} = conn, _opts)
      when method in ["PUT", "POST"] do
    if raw_route?(Enum.map(path_info, &URI.decode/1)),
      do: Plug.Conn.register_before_send(%{conn | body_params: %{}}, &close_on_refusal/1),
      else: conn
  end

  def call(conn, _opts), do: conn

  # A refusal (bad token, rate limit, unknown segment, lost lease, bad name)
  # is usually sent with the body unread. On HTTP/1.x keep-alive the server
  # would then drain that body to reuse the connection, so close it instead.
  # HTTP/2 forbids the header and resets the stream itself.
  defp close_on_refusal(%Plug.Conn{status: status} = conn) when status >= 400 do
    if Plug.Conn.get_http_protocol(conn) in [:"HTTP/1.0", :"HTTP/1.1"],
      do: Plug.Conn.put_resp_header(conn, "connection", "close"),
      else: conn
  end

  defp close_on_refusal(conn), do: conn

  defp raw_route?(["api", "segments", _id, "checkpoint"]), do: true
  defp raw_route?(["api", "segments", _id, "files", _name]), do: true
  defp raw_route?(_), do: false
end
