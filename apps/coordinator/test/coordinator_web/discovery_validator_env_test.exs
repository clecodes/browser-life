defmodule CoordinatorWeb.DiscoveryValidatorEnvTest do
  use ExUnit.Case, async: false

  alias Coordinator.Discovery
  alias CoordinatorWeb.DiscoveryController

  test "validator_env clears secrets and keeps the allowlist" do
    env =
      DiscoveryController.validator_env(%{
        "PATH" => "/bin",
        "SECRET_KEY_BASE" => "x",
        "BL_ADMIN_TOKEN" => "y",
        "BL_DISCOVERY_JOIN_TOKEN" => "z",
        "BL_GARDEN_ISLAND_TOKEN" => "w",
        "DENO_DIR" => "/d"
      })

    assert {"SECRET_KEY_BASE", nil} in env
    assert {"BL_ADMIN_TOKEN", nil} in env
    assert {"BL_DISCOVERY_JOIN_TOKEN", nil} in env
    assert {"BL_GARDEN_ISLAND_TOKEN", nil} in env
    refute Enum.any?(env, fn {name, _} -> name in ["PATH", "DENO_DIR"] end)
  end

  test "a child process cannot see a cleared variable" do
    System.put_env("BL_PLAN_010_PROBE", "present")
    on_exit(fn -> System.delete_env("BL_PLAN_010_PROBE") end)

    assert {"absent", 0} =
             System.cmd("sh", ["-c", "printf %s \"${BL_PLAN_010_PROBE-absent}\""],
               env: DiscoveryController.validator_env()
             )
  end

  test "run_validator launches the validator without the coordinator's environment" do
    dir = Path.join(System.tmp_dir!(), "bl-validator-env-#{System.unique_integer([:positive])}")
    start_supervised!({Discovery, data_dir: dir, queue_data_dir: dir <> "-q", lease_ms: 60_000})

    prev = Application.get_env(:coordinator, :discovery_validator)
    System.put_env("BL_PLAN_010_PROBE", "present")

    on_exit(fn ->
      System.delete_env("BL_PLAN_010_PROBE")
      Application.put_env(:coordinator, :discovery_validator, prev)
      File.rm_rf(dir)
      File.rm_rf(dir <> "-q")
    end)

    # Prints a valid verdict only when the synthetic variable is absent.
    script =
      ~S|if [ -z "${BL_PLAN_010_PROBE+set}" ]; then printf '{"valid":true,"errors":[],"canonical":null}'; else printf '{"valid":false,"errors":["leaked"],"canonical":null}'; fi|

    Application.put_env(:coordinator, :discovery_validator, ["sh", "-c", script, "sh"])

    sha = fn n -> String.duplicate(Integer.to_string(n), 64) end

    blob = fn n ->
      path = Discovery.blob_path(dir, sha.(n))
      File.mkdir_p!(Path.dirname(path))
      File.write!(path, "{}")
    end

    for n <- 1..3, do: blob.(n)

    info = %{
      manifest_sha: sha.(1),
      case_sha: sha.(2),
      initial_sha: sha.(3),
      attempt: %{files: Map.new(Discovery.file_names(), &{&1, sha.(1)})}
    }

    assert {:ok, %{valid: true, errors: []}} = DiscoveryController.run_validator(info)
  end
end
