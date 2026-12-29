"""Creates the two files the page needs. Run: python refactored/prepare/main.py"""
from load import load_results
from tables import build_data
from world_map import build_world
from write import write_script


def main():
    results = load_results()
    write_script("data", build_data(results))
    write_script("world", build_world())


if __name__ == "__main__":
    main()
