defmodule CoordinatorWeb.BodyReadCounter do
  @moduledoc false
  # Wraps the test adapter and counts request-body reads in the process dictionary.
  def read_req_body({inner, state}, opts) do
    Process.put(:body_reads, (Process.get(:body_reads) || 0) + 1)
    {:ok, body, state} = inner.read_req_body(state, opts)
    {:ok, body, {inner, state}}
  end

  def send_resp({inner, state}, status, headers, body) do
    {:ok, body, state} = inner.send_resp(state, status, headers, body)
    {:ok, body, {inner, state}}
  end

  def get_peer_data({inner, state}), do: inner.get_peer_data(state)
  def get_http_protocol({inner, state}), do: inner.get_http_protocol(state)
end
